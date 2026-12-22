// Con TypeORM 1.x estas exportaciones ya no existen; el módulo original de
// @nestjs/typeorm las resuelve a undefined, pero usa import.meta y Jest no
// puede cargarlo como CommonJS.
module.exports = { Connection: undefined, AbstractRepository: undefined };
