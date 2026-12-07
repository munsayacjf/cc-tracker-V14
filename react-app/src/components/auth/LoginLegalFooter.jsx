export default function LoginLegalFooter() {
  const termsUrl = `${import.meta.env.BASE_URL}terms.html`;

  return (
    <footer className="login-legal">
      By continuing with Google, you agree to our <a href={termsUrl} target="_blank" rel="noreferrer">Terms &amp; Privacy Policy</a>.
    </footer>
  );
}
