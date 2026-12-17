import Image from 'next/image';
import Link from 'next/link';

export function Brand() {
  return <Link href="/" className="brand" aria-label="Hacktivist Haven home">
    <Image src="/brand/hh.png" alt="" width={42} height={39} priority />
    <span>HACKTIVIST<br/>HAVEN</span>
  </Link>;
}
