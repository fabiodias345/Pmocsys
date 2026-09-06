const WEB_ROLES = ['admin', 'admin_financial', 'admin_technical'];
const fullAdmin = (user) => user?.role === 'admin';
const technicalAdmin = (user) => ['admin', 'admin_technical'].includes(user?.role);
const financialAdmin = (user) => ['admin', 'admin_financial'].includes(user?.role);
const webAdmin = (user) => WEB_ROLES.includes(user?.role);

module.exports = { fullAdmin, technicalAdmin, financialAdmin, webAdmin };
