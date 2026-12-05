import type { Metadata } from "next";
import RegistrationForm from "@/app/ui/registration/registration-form";
import { sanitizeNext } from "@/app/lib/nextPath";

export const metadata: Metadata = { title: "Sign in" };

export default async function RegistrationPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const next = sanitizeNext((await searchParams).next);
  return <RegistrationForm next={next} />;
}