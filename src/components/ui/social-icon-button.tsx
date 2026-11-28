import { forwardRef } from "react";
import { Button, ButtonProps } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

interface SocialIconButtonProps extends Omit<ButtonProps, "size" | "variant"> {
  label: string;
}

export const SocialIconButton = forwardRef<HTMLButtonElement, SocialIconButtonProps>(
  ({ label, children, ...props }, ref) => (
    <Tooltip delayDuration={500}>
      <TooltipTrigger asChild>
        <Button ref={ref} type="button" variant="socialIcon" size="icon" aria-label={label} {...props}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  ),
);
SocialIconButton.displayName = "SocialIconButton";