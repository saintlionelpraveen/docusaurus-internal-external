const bcrypt = require('bcryptjs');
console.log(bcrypt.compareSync('SuperSecretPass123!', '$2b$12$iE6Uy8mT9XJiYY7zmhUR4ux3MFUPX2vEy66tr/5arykUzRZQ4rhn2'));
