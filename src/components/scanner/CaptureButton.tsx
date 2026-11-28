import { useRef } from "react";
import { cn } from "@/lib/utils";

interface CaptureButtonProps {
  disabled?: boolean;
  /** Camera still starting: the tap is accepted and fires once it is ready. */
  pending?: boolean;
  onClick: () => void;
}

export function CaptureButton({ disabled = false, pending = false, onClick }: CaptureButtonProps) {
  const lastPointerAt = useRef(0);

  return (
    <div className="flex flex-col items-center gap-2">
      <button
        type="button"
        aria-label="Capturar foto"
        aria-busy={pending}
        disabled={disabled}
        data-tip="capture-button"
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          lastPointerAt.current = Date.now();
          onClick();
        }}
        onClick={() => {
          // Keyboard / assistive activation; pointer taps already fired on press.
          if (Date.now() - lastPointerAt.current < 800) return;
          onClick();
        }}
        className={cn(
          "relative h-[72px] w-[72px] rounded-full p-0 touch-manipulation select-none transition-transform duration-100",
          "active:scale-90 disabled:opacity-50 disabled:pointer-events-none",
          "flex items-center justify-center [-webkit-tap-highlight-color:transparent]",
        )}
      >
        <div
          className={cn(
            "w-[72px] h-[72px] rounded-full flex items-center justify-center border-[3px] border-white/80",
            pending && "border-t-transparent animate-spin",
          )}
        />
        <div className="absolute w-[58px] h-[58px] rounded-full bg-white/90" />
      </button>
    </div>
  );
}
