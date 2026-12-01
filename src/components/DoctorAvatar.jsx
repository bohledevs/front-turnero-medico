import { useState } from "react";
import { fullName, initials } from "../lib/domain";

/**
 * Muestra la fotografía del profesional.
 * Si no tiene foto o falla la carga, muestra sus iniciales.
 */
export default function DoctorAvatar({ doctor, large = false }) {
  // Se guarda qué foto falló: si cambia la URL, se vuelve a intentar sin un efecto.
  const [failedPhoto, setFailedPhoto] = useState(null);

  const photo = doctor.fotoUrl?.trim();
  const imageError = Boolean(photo) && failedPhoto === photo;

  const className = [
    "avatar",
    "doctor-avatar",
    large ? "large" : "",
    `tone-${Number(doctor.id) % 4}`,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={className}>
      {photo && !imageError ? (
        <img
          src={photo}
          alt={`Foto de ${fullName(doctor)}`}
          className="doctor-photo"
          loading="lazy"
          onError={() => setFailedPhoto(photo)}
        />
      ) : (
        <span aria-label={`Iniciales de ${fullName(doctor)}`}>
          {initials(doctor)}
        </span>
      )}
    </div>
  );
}
