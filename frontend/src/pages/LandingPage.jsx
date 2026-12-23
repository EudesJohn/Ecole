import { Link } from 'react-router-dom';
import { GraduationCap } from 'lucide-react';

export default function LandingPage() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
      <section
        className="w-full max-w-lg rounded-2xl bg-white p-8 shadow-lg text-center"
        aria-labelledby="registration-title"
      >
        <GraduationCap className="mx-auto mb-6 text-blue-800" size={48} aria-hidden="true" />
        <h1 id="registration-title" className="text-2xl font-bold text-slate-900">
          Créer un établissement
        </h1>
        <p className="mt-4 text-slate-700">
          Les inscriptions sont gérées sur invitation. Contactez le responsable de la plateforme
          pour ouvrir l’espace de votre établissement.
        </p>
        <p className="mt-4 text-slate-700">
          Si votre compte existe déjà, utilisez vos identifiants pour accéder au portail.
        </p>
        <Link
          to="/login"
          className="mt-6 inline-block rounded-xl bg-blue-800 px-6 py-3 font-semibold text-white"
        >
          Accéder à la connexion
        </Link>
      </section>
    </main>
  );
}
