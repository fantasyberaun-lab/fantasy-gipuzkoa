export default function Insignia({ children, titulo }: { children: React.ReactNode; titulo?: string }) {
  return (
    <span
      title={titulo}
      className="rounded-full bg-neutral-100 px-1.5 py-0.5 text-[10px] font-semibold text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300"
    >
      {children}
    </span>
  );
}
