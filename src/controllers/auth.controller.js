// src/controllers/auth.controller.js
import UserModel from '../models/user.model.js';
import VerificationCodes from '../services/verificationCode.service.js';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
import nodemailer from 'nodemailer';
dotenv.config();


const JWT_SECRET = process.env.JWT_SECRET;
const REFRESH_TOKEN_SECRET = process.env.REFRESH_TOKEN_SECRET;
const SALT_ROUNDS = 10;
const transporter = nodemailer.createTransport({
  host: 'mail.polgussi.cat',   // o smtp.polgussi.cat — depèn del proveïdor
  port: 587,                    // 465 (SSL) o 587 (TLS)
  secure: false,                 // true per 465, false per 587
  requireTLS: true,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASSWORD
  }
});
transporter.verify((error, success) => {
  if (error) {
    console.error('Error de connexió SMTP:', error);
  } else {
    console.log('Servidor llest per enviar correus!');
  }
});

const REFRESH_TOKEN_EXPIRES_IN_DAYS = 365; // Per exemple, 365 dies

const login = async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ message: 'Usuari i contrasenya són necessaris.' });
  }

  try {
    const user = await UserModel.findByUsername(username);

    if (!user) {
      return res.status(401).json({ message: 'Credencials invàlides.' });
    }

    // **Comparació de la contrasenya hashejada amb bcrypt.compare**
    const passwordMatch = await bcrypt.compare(password, user.password); // Compara la contrasenya en text pla amb la hashejada

    if (passwordMatch) {
      const tokenPayload = {id: user.id, username: user.username};
      
      // Genera un token JWT
      const accessToken = jwt.sign( tokenPayload , JWT_SECRET, { expiresIn: '15m' }); // Expira en 15 minuts

      const refreshToken = jwt.sign(tokenPayload, REFRESH_TOKEN_SECRET, { expiresIn: '365d' }); // Expira en 1 any

      await UserModel.saveRefreshToken(user.id, refreshToken, REFRESH_TOKEN_EXPIRES_IN_DAYS); // Guarda el refresh token a la base de dades
      
      let formattedStartDay = null;
      if (user.startDay) {
        const d = new Date(user.startDay);
        formattedStartDay = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      }

      return res.status(200).json({ 
        message: 'Login correcte', 
        accessToken: accessToken, 
        refreshToken: refreshToken, 
        userId: user.id, 
        startDay: formattedStartDay,
        email: user.email,
        birthdate: user.birthdate,
        verified: user.email_validated
});
    } else {
      return res.status(401).json({ message: 'Credencials invàlides.' });
    }
  } catch (error) {
    console.error('Error durant el login:', error);
    return res.status(500).json({ message: 'Error en el servidor durant el login.' });
  }
};


const register = async (req, res) => {
  const { username, password, email, birthdate } = req.body;

  console.log("Sol·licitud de registre");

  if (!username || !password || !email || !birthdate) {
    return res.status(400).json({ message: 'Usuari, contrasenya, email i data neixament són necessaris.' });
  }

  try {
    // Verifica si ja existeix un usuari amb aquest username o email
    const existingUserUsername = await UserModel.findByUsername(username);
    if (existingUserUsername) {
      console.log("Nom d'usuari ja existeix");
      return res.status(409).json({ message: 'Nom d\'usuari ja existeix.' }); // 409 Conflict
    }
    const existingUserEmail = await UserModel.findByEmail(email);
    if (existingUserEmail) {
      console.log("Correu ja existeix");
      return res.status(409).json({ message: 'Email ja registrat.' }); // 409 Conflict
    }

    // Hasheja la contrasenya
    const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);

    // Crea el nou usuari a la base de dades
    const userId = await UserModel.createUser(username, hashedPassword, email, birthdate);

    const tokenPayload = { id: userId, username: username };

    // Opcional: Genera un token JWT i retorna'l per fer login automàtic després del registre
    const accessToken = jwt.sign(tokenPayload, JWT_SECRET, { expiresIn: '15m' });
    const refreshToken = jwt.sign(tokenPayload, REFRESH_TOKEN_SECRET, { expiresIn: '3y' });

    await UserModel.saveRefreshToken(userId, refreshToken, REFRESH_TOKEN_EXPIRES_IN_DAYS); // Guarda el refresh token a la base de dades

    return res.status(201).json(
      { message: 'Usuari registrat correctament',
        userId: userId,
        accessToken: accessToken,
        refreshToken: refreshToken,
        email: email,
        birthdate: birthdate
      }); // 201 Created
  } catch (error) {
    console.error('Error durant el registre:', error);
    return res.status(500).json({ message: 'Error en el servidor durant el registre.' });
  }
};

const refreshToken = async (req, res) => {
  const authHeader = req.headers['authorization'];
  const clientRefreshToken = authHeader && authHeader.split(' ')[1];

  if (!clientRefreshToken) {
    return res.status(401).json({ message: "No s'ha proporcionat un refresh token." });
  }

  try {
    // 1. Verifiquem la signatura criptogràfica (si ha caducat, això petarà i anirà al catch)
    const decoded = jwt.verify(clientRefreshToken, REFRESH_TOKEN_SECRET);

    // 2. Verifiquem si existeix a la Base de Dades (Whitelist)
    const storedToken = await UserModel.findRefreshToken(decoded.id, clientRefreshToken);
    
    if (!storedToken) {
      // Si el token és vàlid criptogràficament però no està a la BD, 
      // vol dir que l'usuari va fer logout o el token va ser revocat.
      return res.status(403).json({ message: 'Refresh Token revocat o no vàlid.' });
    }

    // 3. Generem NOMÉS un nou Access Token
    const newAccessToken = jwt.sign(
      { id: decoded.id, username: decoded.username },
      JWT_SECRET,
      { expiresIn: '15m' } // 1 minut (o 15m)
    );

    // --- CORRECCIÓ CLAU ---
    // NO esborrem el refresh token.
    // NO tornem a guardar el refresh token.
    // Simplement el deixem viure a la BD fins que caduqui naturalment (365 dies).
    
    return res.status(200).json({
      accessToken: newAccessToken,
      refreshToken: clientRefreshToken, // Retornem el mateix per coherència
    });

  } catch (error) {
    console.error('Error durant la renovació del token:', error.message);
    return res.status(403).json({ message: 'Refresh Token invàlid o expirat.' });
  }
};

const logout = async (req, res) => {
    const authHeader = req.headers['authorization'];
    const clientRefreshToken = authHeader && authHeader.split(' ')[1]; // Esperem el refresh token

    if (!clientRefreshToken) {
        return res.status(400).json({ message: 'Refresh Token no proporcionat.' });
    }

    try {
        // Opcional: Verifica el refresh token per obtenir el userId abans d'eliminar
        const decoded = jwt.verify(clientRefreshToken, REFRESH_TOKEN_SECRET);

        // Elimina el refresh token de la base de dades
        await UserModel.deleteRefreshToken(clientRefreshToken);

        return res.status(200).json({ message: 'Sessió tancada correctament.' });
    } catch (error) {
        console.error('Error durant el logout:', error.message);
        // Si el token és invàlid aquí, potser ja ha expirat o ha estat revocat
        return res.status(200).json({ message: 'Sessió tancada (token ja invàlid o expirat).' });
    }
};

const isValidEmail = (email) =>
  typeof email === 'string' && email.length <= 254 && email.includes('@');

const CODE_ERRORS = {
  missing: 'No hi ha cap codi pendent',
  expired: 'El codi ha caducat',
  wrong: 'Codi incorrecte',
};

const verifyCode = async (req, res) => {
  const { email, code } = req.body;

  if (!isValidEmail(email) || typeof code !== 'string') {
    return res.status(400).json({ error: 'Falten camps obligatoris.' });
  }

  const result = VerificationCodes.consumeCode('verify', email, code);
  if (result !== 'ok') {
    return res.status(400).json({ error: CODE_ERRORS[result] });
  }

  try {
    await UserModel.emailVerified(email);
    return res.status(200).json({ message: 'Correu verificat correctament!' });
  } catch (error) {
    console.error('Error verificant el correu:', error);
    return res.status(500).json({ error: 'Error al verificar el correu.' });
  }
}

const sendVerification = async (req, res) => {
  const { email } = req.body;

  if (!isValidEmail(email)) {
    return res.status(400).json({ error: 'El correu és necessari.' });
  }

  const code = VerificationCodes.issueCode('verify', email);
  if (!code) {
    return res.status(429).json({ error: 'Massa codis demanats. Torna-ho a provar més tard.' });
  }

  try {
    await sendVerificationEmail(email, code);
    return res.status(200).json({ message: 'Codi enviat!' });
  } catch (error) {
    VerificationCodes.cancelCode('verify', email);
    console.error('Error enviant email:', error); // <-- mira aquest log al servidor
    return res.status(500).json({ error: 'No s\'ha pogut enviar el codi.' });
  }
}

async function sendVerificationEmail(email, code) {
  const { text, html } = renderEmail({
    title: 'Verifica el teu correu',
    intro: 'Gràcies per registrar-te a BirraWrapped. Introdueix aquest codi a l\'aplicació per verificar el teu correu.',
    code,
    outro: 'Si no t\'has registrat a BirraWrapped, pots ignorar aquest correu.',
  });

  await transporter.sendMail({
    from: '"BirraWrapped" <noreply@polgussi.cat>',
    to: email,
    subject: 'Verifica el teu correu de BirraWrapped',
    text,
    html,
    headers: mailHeaders,
  });
}

const sendResetCode = async (req, res) => {
  const { email } = req.body;

  if (!isValidEmail(email)) {
    return res.status(400).json({ error: 'El correu és necessari.' });
  }

  // Generem el codi abans de mirar si l'usuari existeix, perquè els límits i
  // els errors siguin iguals tant si el correu està registrat com si no.
  const code = VerificationCodes.issueCode('reset', email);
  if (!code) {
    return res.status(429).json({ error: 'Massa codis demanats. Torna-ho a provar més tard.' });
  }

  try {
    const user = await UserModel.findByEmail(email);
    if (!user) {
      // Per seguretat, no confirmem si el correu existeix o no
      return res.status(200).json({ message: 'Si el correu existeix, rebràs un codi.' });
    }

    await sendResetEmail(email, code);
    return res.status(200).json({ message: 'Si el correu existeix, rebràs un codi.' });
  } catch (error) {
    VerificationCodes.cancelCode('reset', email);
    console.error('Error enviant email de reset:', error);
    return res.status(500).json({ error: 'No s\'ha pogut enviar el codi.' });
  }
};

const resetPassword = async (req, res) => {
  const { email, code, newPassword } = req.body;

  if (!isValidEmail(email) || typeof code !== 'string' || typeof newPassword !== 'string' || !newPassword) {
    return res.status(400).json({ error: 'Falten camps obligatoris.' });
  }

  const result = VerificationCodes.consumeCode('reset', email, code);
  if (result !== 'ok') {
    return res.status(400).json({ error: CODE_ERRORS[result] });
  }

  try {
    const hashedPassword = await bcrypt.hash(newPassword, SALT_ROUNDS);
    await UserModel.updatePasswordByEmail(email, hashedPassword);
    return res.status(200).json({ message: 'Contrasenya canviada correctament!' });
  } catch (error) {
    console.error('Error canviant la contrasenya:', error);
    return res.status(500).json({ error: 'Error al canviar la contrasenya.' });
  }
};

async function sendResetEmail(email, code) {
  const { text, html } = renderEmail({
    title: 'Recuperació de contrasenya',
    intro: 'Has demanat recuperar la contrasenya del teu compte de BirraWrapped.',
    code,
    outro: 'Si no has estat tu, pots ignorar aquest correu: la teva contrasenya no canviarà.',
  });

  await transporter.sendMail({
    from: '"BirraWrapped" <noreply@polgussi.cat>',
    to: email,
    subject: 'Recuperació de contrasenya de BirraWrapped',
    text,
    html,
    headers: mailHeaders,
  });
}

function renderEmail({ title, intro, code, outro }) {
  const text =
`Hola,

${intro}

El teu codi és: ${code}

Caduca en 10 minuts. ${outro}

— L'equip de BirraWrapped`;

  const html =
`<!DOCTYPE html>
<html lang="ca">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title}</title>
</head>
<body style="font-family: Arial, sans-serif; color: #222; max-width: 480px; margin: auto; padding: 16px;">
  <h2>${title}</h2>
  <p>Hola,</p>
  <p>${intro}</p>
  <p>El teu codi és:</p>
  <p style="font-size: 28px; letter-spacing: 4px; margin: 16px 0;"><strong>${code}</strong></p>
  <p>Caduca en 10 minuts.</p>
  <p style="color: #666; font-size: 13px;">${outro}</p>
  <p style="color: #666; font-size: 13px;">— L'equip de BirraWrapped</p>
</body>
</html>`;

  return { text, html };
}

const mailHeaders = {
  'Auto-Submitted': 'auto-generated',
  'X-Auto-Response-Suppress': 'All',
};

export default {
  login,
  register,
  refreshToken,
  logout,
  verifyCode,
  sendVerification,
  sendResetCode,
  resetPassword,
};
