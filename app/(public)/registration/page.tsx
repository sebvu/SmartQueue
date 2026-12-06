import type { Metadata } from "next";
import RegistrationForm from "@/app/ui/registration/registration-form";
import { parseAuthMode } from "@/app/lib/authMode";
import { sanitizeNext } from "@/app/lib/nextPath";

type SearchParams = Promise<{ next?: string | string[]; mode?: string | string[] }>;

export async function generateMetadata({
  searchParams,
}: {
  searchParams: SearchParams;
}): Promise<Metadata> {
  const mode = parseAuthMode((await searchParams).mode);
  return { title: mode === "register" ? "Create account" : "Sign in" };
}

export default async function RegistrationPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const { next: rawNext, mode: rawMode } = await searchParams;
  const next = sanitizeNext(rawNext);
  return <RegistrationForm mode={parseAuthMode(rawMode)} next={next} />;
}