import React from 'react';
import { AIAssistantChat } from '../../components/AIAssistantChat';

export const AIAssistantPage: React.FC = () => {
  return (
    <div className="w-full">
      <AIAssistantChat isOpen={true} onClose={() => {}} mode="page" />
    </div>
  );
};