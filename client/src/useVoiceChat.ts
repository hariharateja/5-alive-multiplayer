import { useCallback, useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import type { IceServerConfig, VoiceMember, VoiceSignal } from '@shared/types';

export type VoiceStatus = 'off' | 'joining' | 'on';
export type PeerState = 'connecting' | 'connected' | 'failed';

interface Peer {
  pc: RTCPeerConnection;
  audio: HTMLAudioElement;
  pendingCandidates: RTCIceCandidateInit[];
  analyser?: AnalyserNode;
}

const SPEAKING_THRESHOLD = 0.04;

/**
 * Voice chat for a game room. Each pair of players is connected directly
 * (WebRTC mesh); the server only relays the connection setup messages.
 * Whoever joins voice later calls everyone already in it.
 */
export function useVoiceChat(socket: Socket | null, myPlayerId: string | null) {
  const [status, setStatus] = useState<VoiceStatus>('off');
  const [muted, setMuted] = useState(false);
  const [members, setMembers] = useState<VoiceMember[]>([]);
  const [peerStates, setPeerStates] = useState<Record<string, PeerState>>({});
  const [speaking, setSpeaking] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  const localStreamRef = useRef<MediaStream | null>(null);
  const localAnalyserRef = useRef<AnalyserNode | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const peersRef = useRef(new Map<string, Peer>());
  const iceServersRef = useRef<IceServerConfig[]>([]);
  const statusRef = useRef<VoiceStatus>('off');
  statusRef.current = status;

  const setPeerState = (id: string, state: PeerState | null) =>
    setPeerStates((prev) => {
      const next = { ...prev };
      if (state) next[id] = state;
      else delete next[id];
      return next;
    });

  const makeAnalyser = (stream: MediaStream): AnalyserNode | undefined => {
    const ctx = audioCtxRef.current;
    if (!ctx) return undefined;
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    ctx.createMediaStreamSource(stream).connect(analyser);
    return analyser;
  };

  const closePeer = useCallback((id: string) => {
    const peer = peersRef.current.get(id);
    if (!peer) return;
    peer.pc.close();
    peer.audio.srcObject = null;
    peersRef.current.delete(id);
    setPeerState(id, null);
  }, []);

  const createPeer = useCallback(
    (remoteId: string, initiator: boolean): Peer | null => {
      const stream = localStreamRef.current;
      if (!socket || !stream) return null;
      closePeer(remoteId);

      const pc = new RTCPeerConnection({ iceServers: iceServersRef.current });
      const audio = new Audio();
      audio.autoplay = true;
      const peer: Peer = { pc, audio, pendingCandidates: [] };
      peersRef.current.set(remoteId, peer);
      setPeerState(remoteId, 'connecting');

      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      pc.onicecandidate = (e) => {
        if (!e.candidate) return;
        const data: VoiceSignal = { type: 'candidate', candidate: e.candidate.toJSON() as never };
        socket.emit('voice_signal', { to: remoteId, data });
      };
      pc.ontrack = (e) => {
        const [remoteStream] = e.streams;
        if (!remoteStream) return;
        audio.srcObject = remoteStream;
        audio.play().catch(() => {});
        peer.analyser = makeAnalyser(remoteStream);
      };
      pc.onconnectionstatechange = () => {
        if (peersRef.current.get(remoteId) !== peer) return;
        if (pc.connectionState === 'connected') setPeerState(remoteId, 'connected');
        else if (pc.connectionState === 'failed') setPeerState(remoteId, 'failed');
      };

      if (initiator) {
        (async () => {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          const data: VoiceSignal = { type: 'offer', sdp: offer.sdp ?? '' };
          socket.emit('voice_signal', { to: remoteId, data });
        })().catch(() => setPeerState(remoteId, 'failed'));
      }
      return peer;
    },
    [socket, closePeer]
  );

  const teardown = useCallback(() => {
    for (const id of Array.from(peersRef.current.keys())) closePeer(id);
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    localAnalyserRef.current = null;
    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
    setSpeaking(new Set());
    setPeerStates({});
    setMuted(false);
    setStatus('off');
  }, [closePeer]);

  const join = useCallback(async () => {
    if (!socket || statusRef.current !== 'off') return;
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Voice needs a secure (https) page and a browser with microphone support.');
      return;
    }
    setStatus('joining');
    try {
      localStreamRef.current = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false,
      });
    } catch {
      setStatus('off');
      setError('Microphone access was blocked. Allow it in your browser to use voice.');
      return;
    }
    audioCtxRef.current = new AudioContext();
    localAnalyserRef.current = makeAnalyser(localStreamRef.current) ?? null;

    socket.emit(
      'voice_join',
      (res: { ok: boolean; error?: string; iceServers?: IceServerConfig[]; peers?: string[] }) => {
        if (!res.ok) {
          teardown();
          setError(res.error ?? 'Could not join voice.');
          return;
        }
        iceServersRef.current = res.iceServers ?? [];
        setStatus('on');
        for (const id of res.peers ?? []) createPeer(id, true);
      }
    );
  }, [socket, createPeer, teardown]);

  const leave = useCallback(() => {
    if (statusRef.current === 'off') return;
    socket?.emit('voice_leave');
    teardown();
  }, [socket, teardown]);

  const toggleMute = useCallback(() => {
    const next = !muted;
    localStreamRef.current?.getAudioTracks().forEach((t) => (t.enabled = !next));
    setMuted(next);
    socket?.emit('voice_mute', { muted: next });
  }, [muted, socket]);

  // Signalling and membership updates from the server.
  useEffect(() => {
    if (!socket) return;

    const onSignal = async ({ from, data }: { from: string; data: VoiceSignal }) => {
      if (statusRef.current !== 'on') return;
      try {
        if (data.type === 'offer') {
          const peer = createPeer(from, false);
          if (!peer) return;
          await peer.pc.setRemoteDescription({ type: 'offer', sdp: data.sdp });
          for (const c of peer.pendingCandidates.splice(0)) await peer.pc.addIceCandidate(c);
          const answer = await peer.pc.createAnswer();
          await peer.pc.setLocalDescription(answer);
          const reply: VoiceSignal = { type: 'answer', sdp: answer.sdp ?? '' };
          socket.emit('voice_signal', { to: from, data: reply });
        } else if (data.type === 'answer') {
          const peer = peersRef.current.get(from);
          if (!peer) return;
          await peer.pc.setRemoteDescription({ type: 'answer', sdp: data.sdp });
          for (const c of peer.pendingCandidates.splice(0)) await peer.pc.addIceCandidate(c);
        } else if (data.type === 'candidate') {
          const peer = peersRef.current.get(from);
          if (!peer) return;
          if (peer.pc.remoteDescription) await peer.pc.addIceCandidate(data.candidate);
          else peer.pendingCandidates.push(data.candidate);
        }
      } catch {
        setPeerState(from, 'failed');
      }
    };

    const onMembers = (list: VoiceMember[]) => {
      setMembers(list);
      const ids = new Set(list.map((m) => m.playerId));
      for (const id of Array.from(peersRef.current.keys())) {
        if (!ids.has(id)) closePeer(id);
      }
    };

    // The server forgets our voice session when the connection drops.
    const onDisconnect = () => {
      teardown();
      setMembers([]);
    };

    socket.on('voice_signal', onSignal);
    socket.on('voice_members', onMembers);
    socket.on('disconnect', onDisconnect);
    return () => {
      socket.off('voice_signal', onSignal);
      socket.off('voice_members', onMembers);
      socket.off('disconnect', onDisconnect);
    };
  }, [socket, createPeer, closePeer, teardown]);

  // Who is talking right now (simple volume meter).
  useEffect(() => {
    if (status !== 'on') return;
    const buf = new Uint8Array(512);
    const level = (a?: AnalyserNode | null) => {
      if (!a) return 0;
      a.getByteTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) sum += ((v - 128) / 128) ** 2;
      return Math.sqrt(sum / buf.length);
    };
    const timer = window.setInterval(() => {
      const next = new Set<string>();
      if (myPlayerId && !muted && level(localAnalyserRef.current) > SPEAKING_THRESHOLD) {
        next.add(myPlayerId);
      }
      for (const [id, peer] of peersRef.current) {
        if (level(peer.analyser) > SPEAKING_THRESHOLD) next.add(id);
      }
      setSpeaking((prev) =>
        prev.size === next.size && [...next].every((id) => prev.has(id)) ? prev : next
      );
    }, 150);
    return () => window.clearInterval(timer);
  }, [status, muted, myPlayerId]);

  // Leave voice when the component using it goes away (e.g. leaving the room).
  const leaveRef = useRef(leave);
  leaveRef.current = leave;
  useEffect(() => () => leaveRef.current(), []);

  return {
    status,
    muted,
    members,
    setMembers,
    peerStates,
    speaking,
    error,
    join,
    leave,
    toggleMute,
  };
}
