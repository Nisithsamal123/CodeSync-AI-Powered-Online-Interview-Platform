import React, { useState, useEffect, useRef } from 'react';
import { Video, VideoOff, Mic, MicOff, Monitor, MonitorOff } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';

const VideoCall = ({ isVideoOn, isAudioOn, isScreenSharing, otherParticipant, socket, interviewId }) => {
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState('disconnected');
  const { user } = useAuth();
  
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const peerConnectionRef = useRef(null);
  const localStreamRef = useRef(null);

  useEffect(() => {
    initializeMedia();
    return () => {
      cleanupMedia();
    };
  }, []);

  useEffect(() => {
    if (socket) {
      setupSocketListeners();
    }
  }, [socket]);

  useEffect(() => {
    if (localStream) {
      updateMediaTracks();
    }
  }, [isVideoOn, isAudioOn]);

  const initializeMedia = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true
      });
      
      setLocalStream(stream);
      localStreamRef.current = stream;
      
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }
    } catch (error) {
      console.error('Error accessing media devices:', error);
    }
  };

  const setupSocketListeners = () => {
    socket.on('offer', handleOffer);
    socket.on('answer', handleAnswer);
    socket.on('ice-candidate', handleIceCandidate);
    socket.on('user-joined', handleUserJoined);
  };

  const createPeerConnection = () => {
    const configuration = {
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' }
      ]
    };

    const pc = new RTCPeerConnection(configuration);
    
    pc.onicecandidate = (event) => {
      if (event.candidate) {
        socket.emit('ice-candidate', {
          to: otherParticipant._id,
          candidate: event.candidate
        });
      }
    };

    pc.ontrack = (event) => {
      setRemoteStream(event.streams[0]);
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = event.streams[0];
      }
    };

    pc.oniceconnectionstatechange = () => {
      setConnectionStatus(pc.iceConnectionState);
    };

    // Add local stream tracks to peer connection
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(track => {
        pc.addTrack(track, localStreamRef.current);
      });
    }

    peerConnectionRef.current = pc;
    return pc;
  };

  const handleUserJoined = async ({ userId, userType }) => {
    if (userType !== user.role) {
      setIsConnecting(true);
      const pc = createPeerConnection();
      
      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        
        socket.emit('offer', {
          to: userId,
          offer: offer
        });
      } catch (error) {
        console.error('Error creating offer:', error);
      }
    }
  };

  const handleOffer = async ({ from, offer }) => {
    setIsConnecting(true);
    const pc = createPeerConnection();
    
    try {
      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      
      socket.emit('answer', {
        to: from,
        answer: answer
      });
    } catch (error) {
      console.error('Error handling offer:', error);
    }
  };

  const handleAnswer = async ({ from, answer }) => {
    try {
      await peerConnectionRef.current.setRemoteDescription(new RTCSessionDescription(answer));
    } catch (error) {
      console.error('Error handling answer:', error);
    }
  };

  const handleIceCandidate = async ({ from, candidate }) => {
    try {
      if (peerConnectionRef.current) {
        await peerConnectionRef.current.addIceCandidate(new RTCIceCandidate(candidate));
      }
    } catch (error) {
      console.error('Error adding ICE candidate:', error);
    }
  };

  const updateMediaTracks = () => {
    if (localStreamRef.current) {
      const videoTrack = localStreamRef.current.getVideoTracks()[0];
      const audioTrack = localStreamRef.current.getAudioTracks()[0];
      
      if (videoTrack) {
        videoTrack.enabled = isVideoOn;
      }
      if (audioTrack) {
        audioTrack.enabled = isAudioOn;
      }
    }
  };

  const cleanupMedia = () => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(track => track.stop());
    }
    if (peerConnectionRef.current) {
      peerConnectionRef.current.close();
    }
  };

  const getConnectionStatusColor = () => {
    switch (connectionStatus) {
      case 'connected':
        return 'bg-green-500';
      case 'connecting':
        return 'bg-yellow-500';
      case 'disconnected':
        return 'bg-red-500';
      default:
        return 'bg-gray-500';
    }
  };

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="bg-gray-800 p-3 rounded-t-lg">
        <div className="flex items-center justify-between">
          <h3 className="text-white font-medium">Video Call</h3>
          <div className="flex items-center space-x-2">
            <div className={`w-2 h-2 rounded-full ${getConnectionStatusColor()}`}></div>
            <span className="text-xs text-gray-300 capitalize">{connectionStatus}</span>
          </div>
        </div>
        {otherParticipant && (
          <p className="text-sm text-gray-400 mt-1">
            {otherParticipant.name} ({otherParticipant.role})
          </p>
        )}
      </div>

      {/* Video Container */}
      <div className="flex-1 bg-gray-900 relative overflow-hidden rounded-b-lg">
        {/* Remote Video */}
        {remoteStream ? (
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <div className="text-center">
              <div className="w-16 h-16 bg-gray-700 rounded-full flex items-center justify-center mx-auto mb-4">
                <Video className="w-8 h-8 text-gray-400" />
              </div>
              <p className="text-gray-400 text-sm">
                {isConnecting ? 'Connecting...' : 'Waiting for other participant'}
              </p>
            </div>
          </div>
        )}

        {/* Local Video (Picture-in-Picture) */}
        {localStream && (
          <div className="absolute bottom-4 right-4 w-32 h-24 bg-gray-800 rounded-lg overflow-hidden border-2 border-gray-600">
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover"
            />
            {/* Media Status Indicators */}
            <div className="absolute top-2 left-2 flex space-x-1">
              {!isVideoOn && (
                <div className="w-6 h-6 bg-red-600 rounded-full flex items-center justify-center">
                  <VideoOff className="w-3 h-3 text-white" />
                </div>
              )}
              {!isAudioOn && (
                <div className="w-6 h-6 bg-red-600 rounded-full flex items-center justify-center">
                  <MicOff className="w-3 h-3 text-white" />
                </div>
              )}
            </div>
          </div>
        )}

        {/* Screen Sharing Indicator */}
        {isScreenSharing && (
          <div className="absolute top-4 left-4 bg-blue-600 text-white px-3 py-1 rounded-full text-sm flex items-center space-x-2">
            <Monitor className="w-4 h-4" />
            <span>Screen Sharing</span>
          </div>
        )}
      </div>

      {/* Connection Info */}
      <div className="bg-gray-800 p-3 rounded-b-lg">
        <div className="text-xs text-gray-400 space-y-1">
          <div className="flex justify-between">
            <span>Local:</span>
            <span className="text-green-400">Connected</span>
          </div>
          <div className="flex justify-between">
            <span>Remote:</span>
            <span className={remoteStream ? 'text-green-400' : 'text-red-400'}>
              {remoteStream ? 'Connected' : 'Disconnected'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default VideoCall;
