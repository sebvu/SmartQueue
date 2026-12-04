import type { Metadata } from "next";
import RegistrationForm from "@/app/ui/registration/registration-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function RegistrationPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const param = (await searchParams).next;
  const raw = (Array.isArray(param) ? param[0] : param) ?? "";
  const next = /^\/(?![/\\])/.test(raw) ? raw : "/user-dashboard";
  return <RegistrationForm next={next} />;
}