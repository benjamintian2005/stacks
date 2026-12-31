'use client';

import { useId, useState } from 'react';
import CropPhoto from '@/components/CropPhoto';
import { CANT_OPEN, openPicture } from '@/lib/picture';

/** A button that opens the photo library, then lets you choose which part to use. */
export default function PhotoButton({
  children,
  className = 'link cursor-pointer',
  onPicture,
  ...crop
}: {
  children: React.ReactNode;
  className?: string;
  /** Uploads and saves it. Whatever it throws is shown, and the photo stays open. */
  onPicture: (picture: Blob) => Promise<void>;
  aspect: number;
  width: number;
}) {
  const id = useId();
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    if (image) URL.revokeObjectURL(image.src);
    setImage(null);
  };

  return (
    <>
      <input
        id={id}
        type="file"
        accept="image/*"
        className="peer sr-only"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          const opened = await openPicture(file).catch(() => null);
          setImage(opened);
          setError(opened ? null : CANT_OPEN);
        }}
      />
      <label htmlFor={id} className={`${className} peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink`}>
        {children}
      </label>
      {error && (
        <span role="alert" className="text-bad">
          {error}
        </span>
      )}
      {image && (
        <CropPhoto
          {...crop}
          image={image}
          onCancel={close}
          onDone={async (picture) => {
            await onPicture(picture);
            close();
          }}
        />
      )}
    </>
  );
}
