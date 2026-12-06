import React from 'react';

interface BoardCrestProps {
  size?: number;
  className?: string;
}

export const BoardCrest: React.FC<BoardCrestProps> = ({ size = 56, className = '' }) => {
  return (
    <img
      src="/assets/msbshse_logo.png"
      alt="Maharashtra State Board of Secondary and Higher Secondary Education, Pune"
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className={`object-contain rounded-full shrink-0 ${className}`}
    />
  );
};
