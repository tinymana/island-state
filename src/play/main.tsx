import '@fontsource/marcellus/latin-400.css'; import '@fontsource/marcellus/latin-ext-400.css'; import '@fontsource/alegreya-sans/latin-400.css'; import '@fontsource/alegreya-sans/latin-500.css'; import '@fontsource/alegreya-sans/latin-700.css'; import '@fontsource/old-standard-tt/latin-400.css'; import '@fontsource/old-standard-tt/latin-700.css';
import '../ui/style.css';
import { createRoot } from 'react-dom/client';
import { App } from '../ui/App';
createRoot(document.getElementById('app')!).render(<App />);
