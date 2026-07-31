import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { io } from 'socket.io-client';
import axios from 'axios';
import toast from 'react-hot-toast';
import { 
  Video, 
  VideoOff, 
  Mic, 
  MicOff, 
  Monitor, 
  MonitorOff,
  Send,
  Play,
  Square,
  Users,
  MessageSquare,
  Settings
} from 'lucide-react';
import CodeEditor from './CodeEditor';
import VideoCall from './VideoCall';
import Chat from './Chat';

const InterviewRoom = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [interview, setInterview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [socket, setSocket] = useState(null);
  const [isConnected, setIsConnected] = useState(false);
  const [showChat, setShowChat] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [interviewStatus, setInterviewStatus] = useState('loading');

  // Video call states
  const [isVideoOn, setIsVideoOn] = useState(true);
  const [isAudioOn, setIsAudioOn] = useState(true);
  const [isScreenSharing, setIsScreenSharing] = useState(false);

  // Code execution states
  const [codeOutput, setCodeOutput] = useState('');
  const [isExecuting, setIsExecuting] = useState(false);

  useEffect(() => {
    fetchInterview();
    initializeSocket();
  }, [id]);

  const fetchInterview = async () => {
    try {
      const response = await axios.get(`/api/interviews/${id}`);
      setInterview(response.data.interview);
      
      // Check if user is authorized for this interview
      const isInterviewer = response.data.interview.interviewer._id === user._id;
      const isCandidate = response.data.interview.candidate._id === user._id;
      
      if (!isInterviewer && !isCandidate) {
        toast.error('You are not authorized to join this interview');
        navigate('/dashboard');
        return;
      }

      setInterviewStatus(response.data.interview.status);
      setLoading(false);
    } catch (error) {
      console.error('Error fetching interview:', error);
      toast.error('Failed to load interview');
      navigate('/dashboard');
    }
  };

  const initializeSocket = () => {
    const newSocket = io('http://localhost:5000');
    
    newSocket.on('connect', () => {
      setIsConnected(true);
      newSocket.emit('join-interview', {
        interviewId: id,
        userId: user._id,
        userType: user.role
      });
    });

    newSocket.on('disconnect', () => {
      setIsConnected(false);
    });

    newSocket.on('user-joined', ({ userId, userType }) => {
      toast.success(`${userType} joined the interview`);
    });

    newSocket.on('user-left', ({ userId }) => {
      toast.error('A participant left the interview');
    });

    newSocket.on('code-update', ({ code, language }) => {
      // Handle real-time code updates
      console.log('Code updated:', code, language);
    });

    newSocket.on('new-message', (message) => {
      // Handle new chat messages
      console.log('New message:', message);
    });

    setSocket(newSocket);

    return () => {
      newSocket.disconnect();
    };
  };

  const startInterview = async () => {
    try {
      await axios.post(`/api/interviews/${id}/start`);
      setInterviewStatus('in-progress');
      toast.success('Interview started!');
    } catch (error) {
      toast.error('Failed to start interview');
    }
  };

  const endInterview = async () => {
    try {
      await axios.post(`/api/interviews/${id}/end`);
      setInterviewStatus('completed');
      toast.success('Interview ended!');
    } catch (error) {
      toast.error('Failed to end interview');
    }
  };

  const executeCode = async (code, language) => {
    setIsExecuting(true);
    try {
      const response = await axios.post('/api/code-execution/run', {
        code,
        language
      });
      
      setCodeOutput(response.data);
      
      if (response.data.success) {
        toast.success('Code executed successfully!');
      } else {
        toast.error('Code execution failed');
      }
    } catch (error) {
      toast.error('Failed to execute code');
      setCodeOutput({ error: 'Execution failed', output: '', success: false });
    } finally {
      setIsExecuting(false);
    }
  };

  const toggleVideo = () => {
    setIsVideoOn(!isVideoOn);
  };

  const toggleAudio = () => {
    setIsAudioOn(!isAudioOn);
  };

  const toggleScreenShare = () => {
    setIsScreenSharing(!isScreenSharing);
    if (socket) {
      if (!isScreenSharing) {
        socket.emit('screen-share-start', { interviewId: id });
      } else {
        socket.emit('screen-share-stop', { interviewId: id });
      }
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (!interview) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <h2 className="text-2xl font-bold text-gray-900 mb-4">Interview not found</h2>
          <button
            onClick={() => navigate('/dashboard')}
            className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700"
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  const isInterviewer = interview.interviewer._id === user._id;
  const otherParticipant = isInterviewer ? interview.candidate : interview.interviewer;

  return (
    <div className="h-screen flex flex-col bg-gray-900">
      {/* Header */}
      <div className="bg-gray-800 text-white p-4 flex items-center justify-between">
        <div className="flex items-center space-x-4">
          <h1 className="text-xl font-bold">{interview.title}</h1>
          <div className="flex items-center space-x-2">
            <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500' : 'bg-red-500'}`}></div>
            <span className="text-sm">{isConnected ? 'Connected' : 'Disconnected'}</span>
          </div>
        </div>
        
        <div className="flex items-center space-x-4">
          {/* Interview Controls */}
          {interviewStatus === 'scheduled' && (
            <button
              onClick={startInterview}
              className="bg-green-600 text-white px-4 py-2 rounded-md hover:bg-green-700 flex items-center space-x-2"
            >
              <Play className="w-4 h-4" />
              <span>Start Interview</span>
            </button>
          )}
          
          {interviewStatus === 'in-progress' && (
            <button
              onClick={endInterview}
              className="bg-red-600 text-white px-4 py-2 rounded-md hover:bg-red-700 flex items-center space-x-2"
            >
              <Square className="w-4 h-4" />
              <span>End Interview</span>
            </button>
          )}

          {/* Video Controls */}
          <div className="flex items-center space-x-2">
            <button
              onClick={toggleVideo}
              className={`p-2 rounded-md ${isVideoOn ? 'bg-gray-600' : 'bg-red-600'}`}
            >
              {isVideoOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
            </button>
            
            <button
              onClick={toggleAudio}
              className={`p-2 rounded-md ${isAudioOn ? 'bg-gray-600' : 'bg-red-600'}`}
            >
              {isAudioOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
            </button>
            
            <button
              onClick={toggleScreenShare}
              className={`p-2 rounded-md ${isScreenSharing ? 'bg-blue-600' : 'bg-gray-600'}`}
            >
              {isScreenSharing ? <MonitorOff className="w-4 h-4" /> : <Monitor className="w-4 h-4" />}
            </button>
          </div>

          {/* Chat Toggle */}
          <button
            onClick={() => setShowChat(!showChat)}
            className="p-2 rounded-md bg-gray-600 hover:bg-gray-700"
          >
            <MessageSquare className="w-4 h-4" />
          </button>

          {/* Settings */}
          <button
            onClick={() => setShowSettings(!showSettings)}
            className="p-2 rounded-md bg-gray-600 hover:bg-gray-700"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex">
        {/* Video Call Section */}
        <div className="w-1/3 bg-gray-800 p-4">
          <VideoCall
            isVideoOn={isVideoOn}
            isAudioOn={isAudioOn}
            isScreenSharing={isScreenSharing}
            otherParticipant={otherParticipant}
            socket={socket}
            interviewId={id}
          />
        </div>

        {/* Code Editor Section */}
        <div className="flex-1 flex flex-col">
          <CodeEditor
            socket={socket}
            interviewId={id}
            onExecuteCode={executeCode}
            isExecuting={isExecuting}
            codeOutput={codeOutput}
          />
        </div>

        {/* Chat Section */}
        {showChat && (
          <div className="w-80 bg-gray-800 border-l border-gray-700">
            <Chat
              socket={socket}
              interviewId={id}
              user={user}
            />
          </div>
        )}
      </div>
    </div>
  );
};

export default InterviewRoom;
