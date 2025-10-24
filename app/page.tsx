import ImageEditor from '@/components/ImageEditor';

export default function Page() {
  return (
    <main className="container">
      <header className="header">
        <h1>Image Editor</h1>
        <p>Edit, crop, filter, rotate, and export images in your browser.</p>
      </header>
      <ImageEditor />
      <footer className="footer">
        <span>Made with Next.js • Works offline</span>
      </footer>
    </main>
  );
}
