import RegistrationForm from "@/app/ui/registration/registration-form";

export default async function RegistrationPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const raw = (await searchParams).next ?? "";
  const next = /^\/(?!\/)/.test(raw) ? raw : "/user-dashboard";
  return <RegistrationForm next={next} />;
}