type LegalKind = 'privacy' | 'terms' | 'cookies';

export function AboutPage() {
  return <div className="container-x py-8"><h1>About FindIt</h1></div>;
}
export function ContactPage() {
  return <div className="container-x py-8"><h1>Contact</h1></div>;
}
export function LegalPage({ kind }: { kind: LegalKind }) {
  return <div className="container-x py-8"><h1>{kind}</h1></div>;
}
export function NotFoundPage() {
  return <div className="container-x py-8"><h1>Not found</h1></div>;
}
