import { Typography } from "@mantine/core";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

interface MarkdownViewProps {
  content: string;
}

// Koristi se i za pregled u formularu i na stranici prilike, pa se tekst prikazuje jednako.
// react-markdown ugrađeni HTML prikazuje kao tekst i uklanja javascript: poveznice;
// zato se NE dodaje rehype-raw i ne koristi dangerouslySetInnerHTML.
export default function MarkdownView({ content }: MarkdownViewProps) {
  return (
    <Typography style={{ overflowWrap: "anywhere" }}>
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
    </Typography>
  );
}
