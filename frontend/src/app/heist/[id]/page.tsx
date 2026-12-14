"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { HeistView } from "@/components/HeistView";

export default function HeistPage() {
  const { id } = useParams<{ id: string }>();
  const valid = /^\d+$/.test(id ?? "") && id !== "0";
  return (
    <div className="pt-4">
      <Link href="/" className="text-sm text-mist transition hover:text-snow">
        ← All heists
      </Link>
      {valid ? (
        <HeistView matchId={BigInt(id)} />
      ) : (
        <p className="mt-8 text-danger">That is not a valid heist number.</p>
      )}
    </div>
  );
}
