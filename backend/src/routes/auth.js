const express = require('express');
const { supabase } = require('../supabase');
const rateLimit = require('../middleware/rateLimit');
const { z, validate } = require('../validation');
const router = express.Router();

router.post(
  '/login',
  rateLimit({ prefix: 'token-login', max: 20 }),
  validate(z.object({ access_token: z.string().min(1).max(16384).regex(/^\S+$/) }).strict()),
  async (req, res) => {
    const { access_token } = req.body;
    try {
      const { data, error } = await supabase.auth.getUser(access_token);
      const user = data?.user;

      if (error || !user) {
        return res.status(401).json({ error: 'Invalid token' });
      }

      res.json({ token: access_token, uid: user.id, email: user.email });
    } catch (_error) {
      res.status(503).json({ error: 'Service d’authentification momentanément indisponible.' });
    }
  },
);

module.exports = router;
