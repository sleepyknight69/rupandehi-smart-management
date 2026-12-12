import React from 'react';
import { AIAssistantChat } from '../../components/AIAssistantChat';

export const AIAssistantPage: React.FC = () => {
  return (
    <div className="h-full flex">
      <AIAssistantChat isOpen={true} onClose={() => {}} />
    </div>
  );
};