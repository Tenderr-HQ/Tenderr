interface OrnderSpinnerProps {
  size?: number | "sm" | "md" | "lg";
  label?: string;
  className?: string;
}

const sizeMap = {
  sm: 16,
  md: 24,
  lg: 40,
};

export default function OrnderSpinner({
  size = "md",
  label = "Loading",
  className = "",
}: OrnderSpinnerProps) {
  const dimension = typeof size === "number" ? size : sizeMap[size];

  return (
    <span
      role="status"
      aria-label={label}
      className={`ornder-spinner ${className}`}
      style={{ width: dimension, height: dimension }}
    >
      <span aria-hidden="true" className="ornder-spinner__orbit" />
      <span aria-hidden="true" className="ornder-spinner__core" />
      <span className="sr-only">{label}</span>
    </span>
  );
}
