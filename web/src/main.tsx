import { Component, StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';

/** Beklenmeyen bir hata bütün sayfayı boşaltmasın: ne olduğu yazılır, sayfa yenilenebilir */
class HataSiniri extends Component<{ children: ReactNode }, { hata?: Error }> {
  state: { hata?: Error } = {};
  static getDerivedStateFromError(hata: Error) {
    return { hata };
  }
  render() {
    if (!this.state.hata) return this.props.children;
    return (
      <div className="empty">
        <div>
          <p>Ekran beklenmeyen bir hata verdi: {this.state.hata.message}</p>
          <button onClick={() => location.reload()}>Sayfayı yenile</button>
        </div>
      </div>
    );
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HataSiniri><App /></HataSiniri>
  </StrictMode>,
);
