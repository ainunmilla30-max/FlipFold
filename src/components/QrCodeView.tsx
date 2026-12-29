import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface QrCodeViewProps {
  value: string;
  size?: number;
  darkColor?: string;
  label?: string;
  className?: string;
}

export const QrCodeView: React.FC<QrCodeViewProps> = ({
  value,
  size = 112,
  darkColor = '#142033',
  label,
  className = '',
}) => {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    if (!value) {
      setDataUrl('');
      return;
    }
    QRCode.toDataURL(value, {
      width: size * 2,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: darkColor,
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch((err) => {
        console.error('QR code render error:', err);
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [value, size, darkColor]);

  if (!dataUrl) return null;

  return (
    <div className={`flex flex-col items-center gap-1.5 ${className}`}>
      <div className="p-1.5 rounded-lg bg-white border border-[#E2EAF3] inline-flex">
        <img
          src={dataUrl}
          alt={`QR Code ${value}`}
          width={size}
          height={size}
          style={{ width: size, height: size }}
          className="block"
        />
      </div>
      <span className="font-mono text-[10px] font-semibold tracking-wide text-[#142033]">
        {value}
      </span>
      {label && (
        <span className="text-[9px] text-[#5A6B82] text-center">{label}</span>
      )}
    </div>
  );
};
