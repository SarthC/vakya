interface PageHeaderProps {
  eyebrow: string;
  title: string;
  subtitle: string;
}

export default function PageHeader({ eyebrow, title, subtitle }: PageHeaderProps) {
  return (
    <div className="mb-8">
      <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#DC2626]">
        {eyebrow}
      </p>
      <h1 className="text-[38px] font-bold tracking-[-0.025em] text-[#0A0A0A] mt-1">
        {title}
      </h1>
      <p className="text-[15px] text-[#6B7280] mt-1">
        {subtitle}
      </p>
    </div>
  );
}
