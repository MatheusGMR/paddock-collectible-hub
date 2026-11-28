import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

interface CaptureButtonProps {
  disabled?: boolean;
  onClick: () => void;
}

export function CaptureButton({
  disabled = false,
  onClick,
}: CaptureButtonProps) {
  return (
    <div className="flex flex-col items-center gap-2">
      {/* Main capture button - minimal social media style */}
      <Button variant="socialIcon" aria-label="Capturar foto"
        disabled={disabled}
        onClick={onClick}
        data-tip="capture-button"
        className={cn(
          "relative h-[72px] w-[72px] rounded-full p-0 touch-manipulation transition-transform duration-100",
          "active:scale-90",
          "disabled:opacity-50 disabled:pointer-events-none",
          "flex items-center justify-center"
        )}
      >
        {/* Outer ring */}
        <div
          className="w-[72px] h-[72px] rounded-full flex items-center justify-center border-[3px] border-white/80"
        >
          {/* Inner circle */}
          <div className="w-[58px] h-[58px] rounded-full bg-white/90" />
        </div>
      </Button>
    </div>
  );
}
