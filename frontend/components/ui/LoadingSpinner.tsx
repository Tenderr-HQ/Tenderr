
import OrnderSpinner from "@/components/ui/OrnderSpinner";

interface LoadingSpinnerProps {
  size?: "sm" | "md" | "lg";
}

export default function LoadingSpinner({
  size = "md",
}: LoadingSpinnerProps) {
  const sizes = {
    sm: 20,
    md: 32,
    lg: 48,
  };

  return (
    <OrnderSpinner size={sizes[size]} label="Loading" />
  );
}
