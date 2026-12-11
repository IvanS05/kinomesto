// Постер фильма. Если ссылки на изображение нет или оно не загрузилось,
// показывается типографская заглушка — чёрный блок с названием фильма.
import { useState } from 'react';

export default function Poster({ movie, size = 'md' }) {
  const [failed, setFailed] = useState(false);

  if (movie.posterUrl && !failed) {
    return (
      <img
        className={`poster poster--${size}`}
        src={movie.posterUrl}
        alt={`Постер фильма «${movie.title}»`}
        loading="lazy"
        onError={() => setFailed(true)}
      />
    );
  }
  // Длина самого длинного слова: по ней CSS уменьшает шрифт, чтобы слово поместилось целиком.
  const longest = Math.max(...movie.title.split(/\s+/).map((w) => w.length));
  return (
    <div className={`poster poster--${size} poster--text`} aria-hidden="true">
      <span className="poster__age">{movie.ageRating}</span>
      <span className="poster__title" style={{ '--longest': longest }}>{movie.title}</span>
    </div>
  );
}
