
interface LoadingSpinnerProps {
  size?: "sm" | "md" | "lg";
}

export default function LoadingSpinner({
  size = "md",
}: LoadingSpinnerProps) {
  const sizes = {
    sm: "h-5 w-5",
    md: "h-8 w-8",
    lg: "h-12 w-12",
  };

  return (
    <div
      className={`${sizes[size]} loading-spinner rounded-full border-[3px] border-white/30 border-t-white`}
      role="status"
      aria-label="Loading"
    />
  );
}
