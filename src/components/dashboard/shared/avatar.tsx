import { cn, initials } from '@/src/lib/utils';

interface AvatarProps {
  name: string;
  src?: string;
  className: string;
}

export default function Avatar({ name, src, className }: AvatarProps) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" className={cn(className, 'object-cover')} />;
  }
  return <div className={className}>{initials(name)}</div>;
}
