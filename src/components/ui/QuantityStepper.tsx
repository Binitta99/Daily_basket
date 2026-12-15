interface Props {
  value: number;
  onChange: (next: number) => void;
  max?: number;
}

export default function QuantityStepper({ value, onChange, max = 10 }: Props) {
  return (
    <div className="inline-flex items-center rounded-xl border">
      <button
        type="button"
        aria-label="Decrease quantity"
        className="h-11 w-11 text-xl"
        onClick={() => onChange(value - 1)}
      >
        −
      </button>
      <span className="w-8 text-center" aria-live="polite">{value}</span>
      <button
        type="button"
        aria-label="Increase quantity"
        className="h-11 w-11 text-xl disabled:opacity-40"
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
      >
        +
      </button>
    </div>
  );
}