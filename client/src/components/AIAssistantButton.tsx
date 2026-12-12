import React, { useState, useEffect, useRef } from 'react';
import { MessageSquare, X, Sparkles, Loader2 } from 'lucide-react';
import { AIAssistantChat } from './AIAssistantChat';

export const AIAssistantButton: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [position, setPosition] = useState({ x: 24, y: 24 });
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const buttonRef = useRef<HTMLDivElement>(null);
  const chatRef = useRef<HTMLDivElement>(null);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
  }, []);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button')) return;
    
    setIsDragging(true);
    const rect = buttonRef.current?.getBoundingClientRect();
    if (rect) {
      setDragOffset({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      });
    }
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  const handleMouseMove = (e: MouseEvent) => {
    if (!isDragging) return;
    const x = e.clientX - dragOffset.x;
    const y = e.clientY - dragOffset.y;
    
    const maxX = window.innerWidth - 60;
    const maxY = window.innerHeight - 60;
    const constrainedX = Math.max(0, Math.min(x, maxX));
    const constrainedY = Math.max(0, Math.min(y, maxY));
    
    setPosition({ x: constrainedX, y: constrainedY });
  };

  const handleMouseUp = () => {
    setIsDragging(false);
    document.removeEventListener('mousemove', handleMouseMove);
    document.removeEventListener('mouseup', handleMouseUp);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setIsOpen(prev => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    const hasVisited = localStorage.getItem('rsm_ai_visited');
    if (!hasVisited) {
      setTimeout(() => {
        setIsOpen(true);
        localStorage.setItem('rsm_ai_visited', 'true');
      }, 5000);
    }
  }, []);

  const toggleChat = () => {
    setIsOpen(prev => !prev);
    if (isMinimized) setIsMinimized(false);
  };

  return (
    <>
      {/* Floating Button */}
      <div
        ref={buttonRef}
        onMouseDown={handleMouseDown}
        style={{
          position: 'fixed',
          bottom: isOpen || isMinimized ? 'auto' : 24,
          right: isOpen || isMinimized ? 'auto' : 24,
          left: isOpen || isMinimized ? position.x : 'auto',
          top: isOpen || isMinimized ? position.y : 'auto',
        }}
        className={`z-50 transition-all duration-300 ${isDragging ? 'cursor-grabbing' : 'cursor-pointer'}`}
      >
        <div className="relative">
          {/* Main Button */}
          <button
            onClick={toggleChat}
            className={`w-14 h-14 rounded-full shadow-xl transition-all duration-300 flex items-center justify-center ${
              isOpen 
                ? 'bg-slate-900 text-white scale-100' 
                : 'bg-gradient-to-br from-purple-600 to-blue-600 text-white hover:scale-105 hover:shadow-2xl'
            }`}
            aria-label={isOpen ? 'Close AI Assistant' : 'Open AI Assistant (Alt+Shift+A)'}
          >
            <Sparkles className="w-7 h-7" />
          </button>

          {/* Notification Badge */}
          {unreadCount > 0 && !isOpen && (
            <span className="absolute -top-1 -right-1 w-5 h-5 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center animate-pulse">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}

          {/* Pulse Ring */}
          {!isOpen && (
            <div className="absolute inset-0 rounded-full bg-gradient-to-br from-purple-600 to-blue-600 opacity-30 animate-ping" />
          )}
        </div>
      </div>

      {/* Minimized Chat Bar */}
      {isMinimized && (
        <div
          ref={chatRef}
          className="fixed bottom-20 right-4 z-50 w-80 bg-white rounded-t-2xl shadow-2xl border border-slate-200 overflow-hidden animate-slide-up"
        >
          <div className="bg-slate-950 text-white px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-purple-600 to-blue-600 flex items-center justify-center">
                <Sparkles className="w-5 h-5 text-white" />
              </div>
              <span className="font-medium text-sm">RSM AI Assistant</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => { setIsMinimized(false); setIsOpen(true); }}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
                title="Expand"
              >
                <Loader2 className="w-4 h-4" />
              </button>
              <button
                onClick={() => { setIsMinimized(false); setIsOpen(false); }}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full Chat Modal */}
      <AIAssistantChat
        isOpen={isOpen}
        onClose={() => { setIsOpen(false); setIsMinimized(false); }}
      />
    </>
  );
};