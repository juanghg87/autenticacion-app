document.addEventListener('DOMContentLoaded', () => {
    // Elementos del DOM
    const registerForm = document.getElementById('register-form');
    const loginForm = document.getElementById('login-form');
    const setup2FA = document.getElementById('setup-2fa');
    const showLoginLink = document.getElementById('show-login');
    const showRegisterLink = document.getElementById('show-register');
    const registerBtn = document.getElementById('register-btn');
    const loginBtn = document.getElementById('login-btn');
    const done2FABtn = document.getElementById('done-2fa');
    const messageDiv = document.getElementById('message');
    const totpContainer = document.getElementById('totp-container');

    let currentUserId = null;

    // Alternar entre formularios
    showLoginLink.addEventListener('click', (e) => {
        e.preventDefault();
        registerForm.style.display = 'none';
        loginForm.style.display = 'block';
        clearMessage();
    });

    showRegisterLink.addEventListener('click', (e) => {
        e.preventDefault();
        loginForm.style.display = 'none';
        registerForm.style.display = 'block';
        clearMessage();
    });

    // Registro de usuario
    registerBtn.addEventListener('click', async () => {
        const username = document.getElementById('username').value;
        const password = document.getElementById('password').value;

        if (!username || !password) {
            showMessage('Por favor, completa todos los campos', 'error');
            return;
        }

        try {
            const response = await fetch('http://localhost:3000/register', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password })
            });

            const data = await response.json();

            if (response.status === 201) {
                currentUserId = data.userId;
                showMessage(data.message, 'success');

                // Mostrar configuración de 2FA
                registerForm.style.display = 'none';
                setup2FA.style.display = 'block';
                setupGoogleAuthenticator(currentUserId);
            } else {
                showMessage(data.error, 'error');
            }
        } catch (error) {
            showMessage('Error de conexión con el servidor', 'error');
        }
    });

    // Configurar Google Authenticator
    async function setupGoogleAuthenticator(userId) {
        try {
            const response = await fetch('http://localhost:3000/setup-2fa', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ userId })
            });

            const data = await response.json();

            if (response.ok) {
                document.getElementById('qr-code').src = data.qrCodeUrl;
                document.getElementById('secret-code').textContent = data.secret;
            } else {
                showMessage(data.error, 'error');
            }
        } catch (error) {
            showMessage('Error al configurar Google Authenticator', 'error');
        }
    }

    // Finalizar configuración de 2FA
    done2FABtn.addEventListener('click', () => {
        setup2FA.style.display = 'none';
        loginForm.style.display = 'block';
        clearMessage();
    });

    // Inicio de sesión
    loginBtn.addEventListener('click', async () => {
        const username = document.getElementById('login-username').value;
        const password = document.getElementById('login-password').value;
        const token = document.getElementById('totp-token').value;

        if (!username || !password) {
            showMessage('Por favor, completa todos los campos', 'error');
            return;
        }

        try {
            const response = await fetch('http://localhost:3000/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password, token })
            });

            const data = await response.json();

            if (response.ok) {
                showMessage(data.message, 'success');
                // Aquí podrías redirigir al usuario a otra página
            } else {
                // Si se requiere token 2FA pero no está visible, mostrarlo
                if (data.error === 'Se requiere token de autenticación' && totpContainer.style.display === 'none') {
                    totpContainer.style.display = 'block';
                    showMessage('Este usuario requiere autenticación de dos factores', 'error');
                } else {
                    showMessage(data.error, 'error');
                }
            }
        } catch (error) {
            showMessage('Error de conexión con el servidor', 'error');
        }
    });

    // Mostrar mensajes
    function showMessage(message, type) {
        messageDiv.textContent = message;
        messageDiv.className = `message ${type}`;
    }

    // Limpiar mensajes
    function clearMessage() {
        messageDiv.textContent = '';
        messageDiv.className = 'message';
    }
});