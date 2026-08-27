import { AlertTriangle } from 'lucide-react';

interface DisclaimerProps {
  text?: string;
  className?: string;
}

export default function Disclaimer({ text, className = '' }: DisclaimerProps) {
  const defaultText = 'AI-generated planning recommendation — requires authorized human validation before operational execution.';
  return (
    <div className={`disclaimer ${className}`}>
      <AlertTriangle size={14} className="mt-0.5 flex-shrink-0" />
      <span>{text || defaultText}</span>
    </div>
  );
}
