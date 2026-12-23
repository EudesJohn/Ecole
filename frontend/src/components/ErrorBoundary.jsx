import { Component } from 'react';
import { GraduationCap } from 'lucide-react';

export default class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;

    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <section
          role="alert"
          className="w-full max-w-lg rounded-2xl bg-white p-8 shadow-lg text-center"
          aria-labelledby="application-error-title"
        >
          <GraduationCap className="mx-auto mb-6 text-blue-800" size={48} aria-hidden="true" />
          <h1 id="application-error-title" className="text-2xl font-bold text-slate-900">
            Le portail ne peut pas s’afficher
          </h1>
          <p className="mt-4 text-slate-700">
            Une erreur de chargement est survenue. Vérifiez votre connexion puis rechargez la page.
            Si le problème persiste, contactez votre administrateur.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-6 w-full rounded-xl bg-blue-800 px-6 py-3 font-semibold text-white hover:bg-blue-900"
          >
            Recharger la page
          </button>
          <a
            href="/login"
            className="mt-4 inline-block py-2 font-semibold text-blue-800 underline underline-offset-4"
          >
            Retour à la connexion
          </a>
        </section>
      </main>
    );
  }
}
