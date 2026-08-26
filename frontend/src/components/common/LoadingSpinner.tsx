import { Loader2 } from 'lucide-react';

interface Props {
  size?: 'sm' | 'md' | 'lg';
  message?: string;
  fullPage?: boolean;
}

export default function LoadingSpinner({ size = 'md', message, fullPage = false }: Props) {
  const sizes = { sm: 16, md: 24, lg: 32 };
  const iconSize = sizes[size];

  const content = (
    <div className="flex flex-col items-center gap-3">
      <Loader2 size={iconSize} className="text-blue-400 animate-spin" />
      {message && <span className="text-slate-400 text-sm">{message}</span>}
    </div>
  );

  if (fullPage) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        {content}
      </div>
    );
  }

  return content;
}
