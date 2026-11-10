"use client";
import Image from "next/image";
import { usePrivateAvatar } from "./use-private-avatar";
export function PrivateAvatar({
  src,
  alt,
  width,
  height,
  className,
}: {
  src: string;
  alt: string;
  width: number;
  height: number;
  className: string;
}) {
  const picture = usePrivateAvatar(src);
  return (
    <div>
      {!picture.failed && (
        <Image
          unoptimized
          key={`${picture.src}:${picture.revision}`}
          src={picture.src}
          alt={alt}
          width={width}
          height={height}
          className={className}
          onLoad={picture.loaded}
          onError={picture.imageFailed}
        />
      )}
      {picture.renewing && (
        <p role="status" className="mt-2 text-sm text-muted">
          Loading picture�
        </p>
      )}
      {picture.failed && (
        <div>
          <p role="status" className="text-sm text-muted">
            Your picture could not load.
          </p>
          <button
            type="button"
            className="mt-2 rounded-lg border border-border-strong px-3 py-2 text-sm"
            disabled={picture.renewing}
            onClick={picture.retry}
          >
            Retry Picture
          </button>
        </div>
      )}
    </div>
  );
}
