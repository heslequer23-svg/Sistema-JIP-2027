/**
 * Tela Dedicada de Acesso & Cadastro de Senha Pessoal (login.html)
 */
(async function () {
  'use strict';

  const { loginWithPassword, changeMyPassword, logout, verifyServerSession, getSession, toast } = window.JIPAuth;

  const params = new URLSearchParams(window.location.search);
  const rawNext = params.get('next') || '';
  const safeNext = (/^[a-z0-9\-]+\.html(\?[a-zA-Z0-9=&_%-]+)?(#[a-z0-9\-]+)?$/i.test(rawNext) && !rawNext.startsWith('login.html'))
    ? rawNext
    : '';

  const loginStepPanel = document.getElementById('loginStepPanel');
  const forcePasswordPanel = document.getElementById('forcePasswordPanel');
  const lpError = document.getElementById('lpError');
  const fpError = document.getElementById('fpError');

  // Se o usuário abriu index.html/login.html direto da pasta (file://), redireciona automaticamente para http://localhost:8086 se estiver ativo
  if (window.location.protocol === 'file:') {
    const targetUrl = `http://localhost:8086/login.html${safeNext ? `?next=${encodeURIComponent(safeNext)}` : ''}`;
    try {
      await fetch('http://localhost:8086/api/health', { mode: 'no-cors', cache: 'no-store' });
      window.location.replace(targetUrl);
      return;
    } catch (_) {
      lpError.innerHTML = ' <strong>Arquivo aberto diretamente da pasta (<code>file://</code>).</strong><br>Para autenticação segura no servidor local, execute <strong>iniciar.bat</strong> na pasta do sistema e acesse <a href="http://localhost:8086/index.html" style="font-weight:800;text-decoration:underline;color:#991B1B;">http://localhost:8086/index.html</a>.';
      lpError.style.display = 'block';
    }
  }

  function getLandingPage(user) {
    if (safeNext) return safeNext;
    if (user && user.role === 'arbitro') return 'painel.html';
    return 'index.html';
  }

  function showForcePasswordStep(user) {
    loginStepPanel.hidden = true;
    forcePasswordPanel.hidden = false;
    document.getElementById('fpUserName').textContent = user ? user.name : 'Operador';
    document.getElementById('fpNewPass').focus();
  }

  function showLoginStep() {
    forcePasswordPanel.hidden = true;
    loginStepPanel.hidden = false;
    document.getElementById('lpEmail').focus();
  }

  function evaluateStrength(pw) {
    let score = 0;
    if (pw.length >= 6) score++;
    if (pw.length >= 10) score++;
    if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
    if (/\d/.test(pw)) score++;
    if (/[^A-Za-z0-9]/.test(pw)) score++;
    if (!pw) return { pct: 0, color: '#CBD5E1', label: 'Força da senha: —' };
    if (score <= 2) return { pct: 33, color: '#EF4444', label: 'Força da senha: Fraca (use letras e números, 8+ caracteres)' };
    if (score === 3) return { pct: 66, color: '#F59E0B', label: 'Força da senha: Média (boa, mas símbolos deixam ainda mais forte)' };
    return { pct: 100, color: '#10B981', label: 'Força da senha: Forte ' };
  }

  // Toggle visibilidade de senha
  document.querySelectorAll('[data-toggle-pass]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const inp = document.getElementById(btn.getAttribute('data-toggle-pass'));
      if (!inp) return;
      const isPass = inp.type === 'password';
      inp.type = isPass ? 'text' : 'password';
      btn.textContent = isPass ? '' : '';
    });
  });

  document.getElementById('fpNewPass').addEventListener('input', (e) => {
    const res = evaluateStrength(e.target.value);
    const bar = document.getElementById('fpStrengthBar');
    bar.style.width = `${res.pct}%`;
    bar.style.background = res.color;
    document.getElementById('fpStrengthLabel').textContent = res.label;
  });

  // Verifica se já há sessão válida no servidor
  const verified = await verifyServerSession();
  if (verified && verified.ok && verified.user) {
    if (verified.mustChangePassword || params.get('forcePassword') === '1') {
      showForcePasswordStep(verified.user);
    } else {
      window.location.replace(getLandingPage(verified.user));
      return;
    }
  } else {
    showLoginStep();
  }

  // Submit Login
  document.getElementById('loginPageForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    lpError.style.display = 'none';
    const btn = document.getElementById('btnLpSubmit');
    const email = document.getElementById('lpEmail').value.trim().toLowerCase();
    const pass = document.getElementById('lpPass').value;

    btn.disabled = true;
    btn.textContent = ' Verificando credenciais...';

    const res = await loginWithPassword(email, pass);
    btn.disabled = false;
    btn.textContent = ' Entrar no Sistema';

    if (!res.ok) {
      lpError.textContent = res.error || 'E-mail ou senha inválidos.';
      lpError.style.display = 'block';
      return;
    }

    if (res.mustChangePassword) {
      showForcePasswordStep(res.user);
      toast('Primeiro acesso confirmado! Crie sua senha pessoal para continuar.', 'info');
      return;
    }

    window.location.replace(getLandingPage(res.user));
  });

  // Submit Troca Obrigatória de Senha (1º Acesso)
  document.getElementById('forcePasswordForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    fpError.style.display = 'none';

    const newPass = document.getElementById('fpNewPass').value.trim();
    const confirmPass = document.getElementById('fpConfirmPass').value.trim();

    if (newPass.length < 6) {
      fpError.textContent = 'A nova senha pessoal deve ter pelo menos 6 caracteres.';
      fpError.style.display = 'block';
      return;
    }
    if (newPass !== confirmPass) {
      fpError.textContent = 'As duas senhas digitadas não coincidem.';
      fpError.style.display = 'block';
      return;
    }

    const btn = document.getElementById('btnFpSubmit');
    btn.disabled = true;
    btn.textContent = ' Criptografando e salvando...';

    const res = await changeMyPassword('', newPass);
    btn.disabled = false;
    btn.textContent = ' Salvar Minha Senha Pessoal e Entrar';

    if (!res.ok) {
      fpError.textContent = res.error || 'Não foi possível salvar a nova senha.';
      fpError.style.display = 'block';
      return;
    }

    const user = res.user || getSession();
    toast('Senha pessoal cadastrada com segurança!', 'success');
    window.location.replace(getLandingPage(user));
  });

  document.getElementById('btnFpLogout').addEventListener('click', () => {
    logout();
  });
})();
