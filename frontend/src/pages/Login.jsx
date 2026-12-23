import { useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { useSchoolLookup } from '../hooks/useSchoolLookup';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Eye, EyeOff, Shield, GraduationCap, Users, Loader2 } from 'lucide-react';

const Login = () => {
  const [mode, setMode] = useState('admin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [matricule, setMatricule] = useState('');
  const [pin, setPin] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [schoolAbbrev, setSchoolAbbrev] = useState('');
  const [lookupAbbrev, setLookupAbbrev] = useState('');
  const [forgotMode, setForgotMode] = useState(false);
  const [recoverEmail, setRecoverEmail] = useState('');
  const [recoverSent, setRecoverSent] = useState(false);
  const [recoverLoading, setRecoverLoading] = useState(false);
  const { login, loginParent, error: profileError } = useAuth();
  const schoolLookup = useSchoolLookup(mode === 'parent' ? lookupAbbrev : null);
  const detectedSchool = schoolLookup.data;
  const navigate = useNavigate();

  const formatMatricule = (value) => {
    // Nettoyer : garder seulement lettres (A-Z) et chiffres
    const clean = value.toUpperCase().replace(/[^A-Z0-9]/g, '');

    // Moins de 5 caractères : afficher tel quel (juste les chiffres du début)
    if (clean.length <= 4) return clean;

    // Séparer : 4 chiffres | lettres (abrév école) | chiffres (année)
    const digits = clean.substring(0, 4); // ex: "0001"
    const rest = clean.substring(4); // ex: "SLB26" ou "JDV26"

    // Extraire la partie lettres (abréviation) et la partie chiffres (année)
    const lettersMatch = rest.match(/^([A-Z]+)/);
    const abbrev = lettersMatch ? lettersMatch[1] : '';

    const afterAbbrev = rest.substring(abbrev.length);
    const yearDigits = afterAbbrev.replace(/[^0-9]/g, '').substring(0, 2);

    if (!abbrev) return `${digits} `;
    if (!yearDigits) return `${digits} ${abbrev}`;
    return `${digits} ${abbrev} ${yearDigits}`.trim();
  };

  // Extract school abbreviation from a matricule string
  const extractAbbrevFromMatricule = (value) => {
    if (!value) return null;
    const clean = value.replace(/\s+/g, '').toUpperCase();
    const match = clean.match(/^0{0,4}\d{0,4}([A-Z]{2,5})/);
    return match ? match[1] : null;
  };

  const changeMode = (nextMode) => {
    setMode(nextMode);
    setShowPassword(false);
    setForgotMode(false);
    setRecoverSent(false);
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      if (mode === 'admin') {
        await login(email, password);
        // Utiliser la redirection racine pour laisser RoleRedirect gérer selon le profil chargé
        navigate('/');
      } else {
        // Parent login: extract school from matricule automatically
        await loginParent(matricule, pin);
        navigate('/parent');
      }
    } catch (err) {
      setError(err.message || 'Erreur de connexion');
    } finally {
      setLoading(false);
    }
  };

  const handleRecover = async (e) => {
    e.preventDefault();
    setRecoverLoading(true);
    setError('');
    try {
      const response = await fetch('/api/admin/recover-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: recoverEmail }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Erreur lors de l'envoi");
      setRecoverSent(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setRecoverLoading(false);
    }
  };

  const tabVariants = {
    hidden: { opacity: 0, y: 15 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.35, ease: 'easeOut' } },
    exit: { opacity: 0, y: -10, transition: { duration: 0.2 } },
  };

  return (
    <div className="min-h-screen min-h-[100svh] bg-gradient-to-br from-slate-50 via-primary-50/30 to-gold-50/40 flex items-center justify-center p-4">
      {/* Background decoration */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute -top-40 -right-40 w-80 h-80 bg-primary-500/5 rounded-full blur-3xl"></div>
        <div className="absolute -bottom-40 -left-40 w-96 h-96 bg-gold-500/5 rounded-full blur-3xl"></div>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 30, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.6, ease: 'easeOut' }}
        className="relative max-w-md w-full"
      >
        <div className="glass-card-lg p-8 md:p-10">
          {profileError && (
            <p role="alert" className="mb-4 text-red-700">
              {profileError}
            </p>
          )}
          {/* Logo & Title */}
          <motion.div
            className="text-center mb-8"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2, duration: 0.5 }}
          >
            <div className="w-20 h-20 mx-auto mb-4 bg-royal-gradient rounded-2xl flex items-center justify-center shadow-glass-lg">
              <GraduationCap className="w-10 h-10 text-gold-300" />
            </div>
            <h1 className="text-4xl md:text-5xl font-display font-bold text-gradient-royal drop-shadow-sm break-words">
              {detectedSchool ? detectedSchool.nom : 'Portail Scolaire'}
            </h1>
            <p className="text-gray-500 mt-2 text-sm font-medium tracking-wide uppercase">
              Portail Sécurisé {detectedSchool ? detectedSchool.abreviation : 'ERP'}
            </p>
          </motion.div>

          {/* Tab Switcher */}
          <div className="flex bg-gray-100/80 rounded-2xl p-1 mb-6 relative">
            <button
              type="button"
              aria-pressed={mode === 'admin'}
              disabled={loading || recoverLoading}
              onClick={() => changeMode('admin')}
              className={`flex-1 py-3 px-4 rounded-xl font-semibold text-sm transition-all duration-300 flex items-center justify-center gap-2 ${
                mode === 'admin'
                  ? 'bg-white shadow-md text-primary-500'
                  : 'text-gray-500 hover:text-primary-400'
              }`}
            >
              <Shield size={16} />
              Admin / Prof
            </button>
            <button
              type="button"
              aria-pressed={mode === 'parent'}
              disabled={loading || recoverLoading}
              onClick={() => changeMode('parent')}
              className={`flex-1 py-3 px-4 rounded-xl font-semibold text-sm transition-all duration-300 flex items-center justify-center gap-2 ${
                mode === 'parent'
                  ? 'bg-white shadow-md text-gold-600'
                  : 'text-gray-500 hover:text-gold-500'
              }`}
            >
              <Users size={16} />
              Parent
            </button>
          </div>

          {/* Form - Forgot Password Mode */}
          {forgotMode ? (
            <form onSubmit={handleRecover} className="space-y-4" aria-busy={recoverLoading}>
              <div className="p-3 bg-blue-50 rounded-xl border border-blue-200/50">
                <p role="status" className="text-xs text-blue-700 font-medium">
                  {recoverSent
                    ? 'Un email de récupération a été envoyé. Vérifiez votre boîte de réception et cliquez sur le lien pour réinitialiser votre mot de passe.'
                    : 'Entrez votre email administratif pour recevoir un lien de réinitialisation.'}
                </p>
              </div>

              {error && (
                <motion.p
                  role="alert"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  className="text-red-600 text-sm text-center font-medium p-3 bg-red-50 rounded-xl border border-red-100"
                >
                  {error}
                </motion.p>
              )}

              {!recoverSent ? (
                <>
                  <div>
                    <label
                      htmlFor="recovery-email"
                      className="block text-sm font-semibold text-gray-700 mb-2"
                    >
                      Email
                    </label>
                    <input
                      id="recovery-email"
                      autoComplete="email"
                      type="email"
                      value={recoverEmail}
                      onChange={(e) => setRecoverEmail(e.target.value)}
                      className="input-slb"
                      placeholder="admin@saintlambert.bj"
                      required
                    />
                  </div>
                  <motion.button
                    type="submit"
                    disabled={recoverLoading}
                    whileHover={{ scale: 1.01 }}
                    whileTap={{ scale: 0.98 }}
                    className="w-full py-4 px-6 rounded-2xl font-bold shadow-xl transition-all duration-300 flex items-center justify-center gap-2 bg-gradient-to-r from-primary-500 to-primary-600 hover:from-primary-600 hover:to-primary-700 text-white disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {recoverLoading ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" /> Envoi en cours...
                      </>
                    ) : (
                      'Envoyer le lien'
                    )}
                  </motion.button>
                  <div className="text-center">
                    <button
                      type="button"
                      onClick={() => {
                        setForgotMode(false);
                        setRecoverSent(false);
                        setError('');
                      }}
                      className="text-xs text-gray-500 hover:text-gray-700 font-medium hover:underline"
                    >
                      Retour à la connexion
                    </button>
                  </div>
                </>
              ) : (
                <div className="text-center">
                  <div className="w-16 h-16 mx-auto mb-4 bg-emerald-100 rounded-full flex items-center justify-center">
                    <svg
                      className="w-8 h-8 text-emerald-600"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setForgotMode(false);
                      setRecoverSent(false);
                      setError('');
                    }}
                    className="text-sm text-primary-500 hover:text-primary-700 font-semibold hover:underline"
                  >
                    Retour à la connexion
                  </button>
                </div>
              )}
            </form>
          ) : (
            /* Form - Normal Login */
            <form onSubmit={handleSubmit} className="space-y-4" aria-busy={loading}>
              <AnimatePresence mode="wait">
                {mode === 'admin' ? (
                  <motion.div
                    key="admin-form"
                    variants={tabVariants}
                    initial="hidden"
                    animate="visible"
                    exit="exit"
                    className="space-y-4"
                  >
                    <div>
                      <label
                        htmlFor="login-email"
                        className="block text-sm font-semibold text-gray-700 mb-2"
                      >
                        Email
                      </label>
                      <input
                        id="login-email"
                        autoComplete="username"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="input-slb"
                        placeholder="admin@saintlambert.bj"
                        required
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="login-password"
                        className="block text-sm font-semibold text-gray-700 mb-2"
                      >
                        Mot de passe
                      </label>
                      <div className="relative">
                        <input
                          id="login-password"
                          autoComplete="current-password"
                          type={showPassword ? 'text' : 'password'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className="input-slb pr-12"
                          placeholder="••••••••"
                          required
                        />
                        <button
                          type="button"
                          aria-label={
                            showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'
                          }
                          aria-pressed={showPassword}
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-1 top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center text-gray-400 hover:text-gray-600 transition-colors"
                        >
                          {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                        </button>
                      </div>
                    </div>
                    <div className="flex justify-end -mt-2">
                      <button
                        type="button"
                        onClick={() => {
                          setForgotMode(true);
                          setError('');
                        }}
                        className="text-xs text-primary-500 hover:text-primary-700 font-semibold hover:underline transition-colors"
                      >
                        Mot de passe oublié ?
                      </button>
                    </div>
                  </motion.div>
                ) : (
                  <motion.div
                    key="parent-form"
                    variants={tabVariants}
                    initial="hidden"
                    animate="visible"
                    exit="exit"
                    className="space-y-4"
                  >
                    <div className="p-3 bg-gold-50 rounded-xl border border-gold-200/50">
                      <p className="text-xs text-gold-700 font-medium">
                        Entrez le matricule et le code PIN parent pour accéder au suivi scolaire.
                      </p>
                    </div>

                    <div>
                      <label
                        htmlFor="login-school-abbreviation"
                        className="block text-sm font-semibold text-gray-700 mb-2"
                      >
                        Abréviation de votre école (optionnel)
                      </label>
                      <div className="flex items-center space-x-3">
                        <input
                          id="login-school-abbreviation"
                          type="text"
                          autoCapitalize="characters"
                          spellCheck={false}
                          aria-describedby="school-lookup-status"
                          value={schoolAbbrev}
                          onChange={(e) => {
                            const value = e.target.value
                              .toUpperCase()
                              .replace(/[^A-Z]/g, '')
                              .substring(0, 5);
                            setSchoolAbbrev(value);
                            setLookupAbbrev(value);
                          }}
                          className="min-w-0 w-full flex-1 px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                          placeholder="Ex: SLB, JDV"
                          maxLength="5"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setLookupAbbrev(schoolAbbrev);
                            schoolLookup.refresh();
                          }}
                          className="shrink-0 px-4 py-3 bg-gray-100 text-sm rounded-lg hover:bg-gray-200 transition-colors disabled:opacity-50"
                          disabled={schoolAbbrev.length < 2 || schoolLookup.loading}
                        >
                          Vérifier
                        </button>
                      </div>
                      <p
                        id="school-lookup-status"
                        role="status"
                        className={`mt-2 text-sm break-words ${detectedSchool ? 'text-green-700' : 'text-slate-600'}`}
                      >
                        {schoolLookup.loading
                          ? 'Recherche de votre établissement…'
                          : schoolLookup.error
                            ? 'Recherche indisponible. Vous pouvez vous connecter ou réessayer.'
                            : detectedSchool
                              ? `École détectée : ${detectedSchool.nom} (${detectedSchool.abreviation})`
                              : schoolLookup.ready
                                ? `Aucune école trouvée avec l’abréviation « ${lookupAbbrev} ».`
                                : ''}
                      </p>
                    </div>

                    <div className="p-3 bg-gold-50 rounded-xl border border-gold-200/50">
                      <p className="text-xs text-gold-700 font-medium">
                        Ou laissez vide pour utiliser la détection automatique depuis le matricule
                      </p>
                    </div>

                    <div>
                      <label
                        htmlFor="login-matricule"
                        className="block text-sm font-semibold text-gray-700 mb-2"
                      >
                        Matricule
                      </label>
                      <input
                        id="login-matricule"
                        autoComplete="username"
                        autoCapitalize="characters"
                        spellCheck={false}
                        type="text"
                        value={matricule}
                        onChange={(e) => {
                          const formatted = formatMatricule(e.target.value);
                          setMatricule(formatted);
                          const abbrev = extractAbbrevFromMatricule(formatted);
                          setLookupAbbrev(abbrev || '');
                        }}
                        className="input-slb font-mono tracking-widest text-center text-lg italic"
                        placeholder="0001 ABC 26"
                        required
                      />
                    </div>

                    {detectedSchool && (
                      <div className="bg-blue-50 border-l-4 border-blue-500 p-3 mb-3 rounded-r">
                        <p className="text-xs font-medium text-blue-800 flex items-center">
                          <svg
                            className="w-4 h-4 mr-1 text-blue-500"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth="2"
                              d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 1118 0z"
                            />
                          </svg>
                          École détectée : <strong>{detectedSchool.nom}</strong> (
                          {detectedSchool.abreviation})
                        </p>
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor="login-parent-pin"
                        className="block text-sm font-semibold text-gray-700 mb-2"
                      >
                        Code PIN Parent
                      </label>
                      <div className="relative">
                        <input
                          id="login-parent-pin"
                          autoComplete="current-password"
                          type={showPassword ? 'text' : 'password'}
                          value={pin}
                          onChange={(e) => setPin(e.target.value)}
                          className="input-slb pr-12 font-mono text-center tracking-[0.2em]"
                          placeholder="••••••••••••"
                          required
                        />
                        <button
                          type="button"
                          aria-label={showPassword ? 'Masquer le code PIN' : 'Afficher le code PIN'}
                          aria-pressed={showPassword}
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-1 top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center text-gray-400 hover:text-gray-600 transition-colors"
                        >
                          {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <AnimatePresence>
                {error && (
                  <motion.p
                    role="alert"
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="text-red-600 text-sm text-center font-medium p-3 bg-red-50 rounded-xl border border-red-100"
                  >
                    {error}
                  </motion.p>
                )}
              </AnimatePresence>

              <motion.button
                type="submit"
                disabled={loading}
                whileHover={{ scale: loading ? 1 : 1.01 }}
                whileTap={{ scale: loading ? 1 : 0.98 }}
                className={`w-full py-4 px-6 rounded-2xl font-bold shadow-xl transition-all duration-300 flex items-center justify-center gap-2 ${
                  mode === 'admin'
                    ? 'bg-gradient-to-r from-primary-500 to-primary-600 hover:from-primary-600 hover:to-primary-700 text-white'
                    : 'bg-gradient-to-r from-gold-500 to-gold-600 hover:from-gold-600 hover:to-gold-700 text-white'
                } disabled:opacity-50 disabled:cursor-not-allowed`}
              >
                {loading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Connexion...
                  </>
                ) : mode === 'admin' ? (
                  'Accéder au portail'
                ) : (
                  'Voir mon enfant'
                )}
              </motion.button>
            </form>
          )}

          {/* Divider */}
          <div className="flex items-center gap-4 my-4">
            <div className="flex-1 h-px bg-gray-200" />
            <span className="text-xs text-gray-400 font-medium">ou</span>
            <div className="flex-1 h-px bg-gray-200" />
          </div>

          {/* Create School CTA */}
          <motion.a
            href="/register"
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.98 }}
            className="w-full py-4 px-6 rounded-2xl font-bold border-2 border-dashed border-gold-300 text-gold-600 bg-gold-50 hover:bg-gold-100 transition-all duration-300 flex items-center justify-center gap-2 text-sm"
          >
            <svg
              className="w-5 h-5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
            </svg>
            Inscrire votre école sur la plateforme
          </motion.a>

          {/* Footer */}
          <p className="text-xs text-gray-400 text-center mt-6 flex items-center justify-center gap-1">
            <Shield size={12} />
            Plateforme ERP Scolaire Sécurisée © 2026
          </p>
        </div>
      </motion.div>
    </div>
  );
};

export default Login;
