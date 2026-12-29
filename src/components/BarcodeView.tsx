import React, { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';

interface BarcodeViewProps {
  value: string;
  height?: number;
  width?: number;
  showValue?: boolean;
  className?: string;
}

export const BarcodeView: React.FC<BarcodeViewProps> = ({
  value,
  height = 44,
  width = 1.6,
  showValue = true,
  className = '',
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (!svgRef.current || !value) return;
    try {
      JsBarcode(svgRef.current, value, {
        format: 'CODE128',
        displayValue: showValue,
        fontSize: 11,
        font: 'JetBrains Mono, monospace',
        height,
        width,
        margin: 4,
        background: '#ffffff',
        lineColor: '#142033',
      });
    } catch (e) {
      console.error('Barcode render error:', e);
    }
  }, [value, height, width, showValue]);

  return <svg ref={svgRef} className={`max-w-full ${className}`} aria-label={`Barcode ${value}`} />;
};
