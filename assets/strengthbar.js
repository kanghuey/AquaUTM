const passwordInput = document.getElementById('password');
const strengthBar = document.getElementById('strength-bar');
const strengthText = document.getElementById('strength-text');

passwordInput.addEventListener('input', () => {
    const val = passwordInput.value;
    let score = 0;

    if (val.length >= 8) score++;
    if (/[A-Z]/.test(val)) score++;
    if (/[0-9]/.test(val)) score++;
    if (/[!@#$%^&*]/.test(val)) score++;

    strengthBar.className = ""; // Reset
    if (val.length === 0) {
        strengthText.innerText = "";
    } else if (score <= 1) {
        strengthBar.classList.add("weak");
        strengthText.innerText = "Weak (Add numbers/symbols)";
    } else if (score === 2) {
        strengthBar.classList.add("fair");
        strengthText.innerText = "Fair";
    } else if (score === 3) {
        strengthBar.classList.add("good");
        strengthText.innerText = "Good";
    } else {
        strengthBar.classList.add("strong");
        strengthText.innerText = "Strong Password";
    }
});