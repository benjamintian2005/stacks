'use client';

import { useRef, useState } from 'react';
import Print from '@/components/Print';

/** A photo you can turn over. What is written on the back only takes part while it is showing. */
export default function Flip({
  photo,
  caption,
  back,
  actions,
  label,
}: {
  /** Tapping it turns it over. */
  photo: React.ReactNode;
  /** What is written on the edge below it. */
  caption: React.ReactNode;
  back: React.ReactNode;
  /** Links along the bottom of the back. */
  actions: React.ReactNode;
  /** What the photo shows. */
  label: string;
}) {
  const [isOver, setIsOver] = useState(false);
  const frontRef = useRef<HTMLButtonElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);

  const turn = () => {
    setIsOver(!isOver);
    // The side that had the focus is about to be out of reach.
    requestAnimationFrame(() => (isOver ? frontRef : backRef).current?.focus({ preventScroll: true }));
  };

  return (
    <div className="[perspective:1200px]">
      <div className={`relative transition-transform duration-500 [transform-style:preserve-3d] ${isOver ? '[transform:rotateY(180deg)]' : ''}`}>
        <div inert={isOver} className="[backface-visibility:hidden]">
          <Print
            photo={
              <button ref={frontRef} type="button" onClick={turn} className="relative block w-full">
                <span className="sr-only">{label}. Turn it over</span>
                {photo}
              </button>
            }
          >
            {caption}
          </Print>
        </div>
        <div inert={!isOver} className="paper absolute inset-0 flex flex-col px-5 pb-12 pt-4.5 [backface-visibility:hidden] [transform:rotateY(180deg)]">
          <div className="min-h-0 flex-1 overflow-y-auto">{back}</div>
          <div className="absolute inset-x-5 bottom-1.5 flex gap-5.5">
            {actions}
            <button ref={backRef} type="button" onClick={turn} className="link ml-auto">
              Turn over
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
