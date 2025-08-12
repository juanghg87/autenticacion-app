const express = require('express');
const bodyParser = require('body-parser');
const bcrypt = require('bcryptjs');
const speakeasy = require('speakeasy');
const sqlite3 = require('sqlite3').verbose();
const QRCode = require('qrcode');

const app = express();
const port = 3000;

// Middleware para parsear JSON
app.use(bodyParser.json());
app.use(express.static('../frontend')); // Servir archivos estáticos del frontend

// Configuración de la base de datos SQLite
const db = new sqlite3.Database('./database.sqlite', (err) => {
    if (err) {
        console.error('Error al conectar con la base de datos:', err.message);
    } else {
        console.log('Conectado a la base de datos SQLite');
        // Crear tabla de usuarios si no existe
        db.run(`CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      two_factor_secret TEXT
    )`);
    }
});

// Endpoint de registro de usuarios
app.post('/register', async (req, res) => {
    const { username, password } = req.body;

    // Validar entrada
    if (!username || !password) {
        return res.status(400).json({ error: 'Usuario y contraseña requeridos' });
    }

    try {
        // Verificar si el usuario ya existe
        db.get('SELECT * FROM users WHERE username = ?', [username], async (err, row) => {
            if (err) {
                return res.status(500).json({ error: 'Error en la base de datos' });
            }

            if (row) {
                return res.status(400).json({ error: 'El usuario ya existe' });
            }

            // Hash de la contraseña con bcrypt
            const salt = await bcrypt.genSalt(10);
            const hashedPassword = await bcrypt.hash(password, salt);

            // Insertar nuevo usuario en la base de datos
            db.run('INSERT INTO users (username, password) VALUES (?, ?)',
                [username, hashedPassword],
                function (err) {
                    if (err) {
                        return res.status(500).json({ error: 'Error al registrar usuario' });
                    }
                    res.status(201).json({
                        message: 'Usuario registrado exitosamente',
                        userId: this.lastID
                    });
                }
            );
        });
    } catch (error) {
        res.status(500).json({ error: 'Error en el servidor' });
    }
});

// Endpoint para configurar Google Authenticator
app.post('/setup-2fa', (req, res) => {
    const { userId } = req.body;

    if (!userId) {
        return res.status(400).json({ error: 'ID de usuario requerido' });
    }

    // Generar secreto para TOTP (Time-based One-Time Password)
    const secret = speakeasy.generateSecret({ length: 20 });

    // Guardar el secreto en la base de datos
    db.run('UPDATE users SET two_factor_secret = ? WHERE id = ?',
        [secret.base32, userId],
        function (err) {
            if (err) {
                return res.status(500).json({ error: 'Error al guardar el secreto' });
            }

            // Generar URL para Google Authenticator
            const otpauthUrl = speakeasy.otpauthURL({
                secret: secret.base32,
                label: 'AutenticacionApp',
                issuer: 'AutenticacionApp'
            });

            // Generar código QR
            QRCode.toDataURL(otpauthUrl, (err, data_url) => {
                if (err) {
                    return res.status(500).json({ error: 'Error generando QR' });
                }
                res.json({
                    secret: secret.base32,
                    qrCodeUrl: data_url
                });
            });
        }
    );
});

// Endpoint de inicio de sesión
app.post('/login', async (req, res) => {
    const { username, password, token } = req.body;

    // Validar entrada
    if (!username || !password) {
        return res.status(400).json({ error: 'Usuario y contraseña requeridos' });
    }

    // Buscar usuario en la base de datos
    db.get('SELECT * FROM users WHERE username = ?', [username], async (err, user) => {
        if (err) {
            return res.status(500).json({ error: 'Error en la base de datos' });
        }

        if (!user) {
            return res.status(401).json({ error: 'Credenciales inválidas' });
        }

        // Verificar contraseña
        const validPassword = await bcrypt.compare(password, user.password);
        if (!validPassword) {
            return res.status(401).json({ error: 'Credenciales inválidas' });
        }

        // Verificar token 2FA si está configurado
        if (user.two_factor_secret) {
            if (!token) {
                return res.status(400).json({ error: 'Se requiere token de autenticación' });
            }

            const verified = speakeasy.totp.verify({
                secret: user.two_factor_secret,
                encoding: 'base32',
                token: token,
                window: 1 // Permite tokens con 30 segundos de diferencia
            });

            if (!verified) {
                return res.status(401).json({ error: 'Token de autenticación inválido' });
            }
        }

        // Autenticación exitosa
        res.json({ message: 'Autenticación satisfactoria' });
    });
});

// Iniciar servidor
app.listen(port, () => {
    console.log(`Servidor backend corriendo en http://localhost:${port}`);
});