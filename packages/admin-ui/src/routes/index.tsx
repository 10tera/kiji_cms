import { createFileRoute } from "@tanstack/react-router";
import { useMessages } from "@/shared/lib/i18n";
import { messages } from "./-messages";

export const Route = createFileRoute("/")({
  component: Home,
});

function Home() {
  const text = useMessages(messages);
  return <h1 className="text-xl font-bold">{text.dashboard}</h1>;
}
