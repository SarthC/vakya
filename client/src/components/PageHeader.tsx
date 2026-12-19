interface PageHeaderProps {
  eyebrow: string;
  title: string;
  subtitle: string;
}

export default function PageHeader({ eyebrow, title, subtitle }: PageHeaderProps) {
  return (
    <div className="mb-4 sm:mb-8">
      <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.08em] text-[#853953]">
        {eyebrow}
      </p>
      <h1 className="text-[22px] sm:text-[38px] font-bold tracking-[-0.025em] text-[#2C2C2C] mt-0.5 sm:mt-1 leading-tight">
        {title}
      </h1>
      <p className="text-[12px] sm:text-[15px] text-[#6B7280] mt-1 leading-snug">
        {subtitle}
      </p>
    </div>
  );
}
