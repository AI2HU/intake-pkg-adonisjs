import type Configure from '@adonisjs/core/commands/configure'
import { stubsRoot } from './stubs/main.ts'

export async function configure(command: Configure) {
  const codemods = await command.createCodemods()

  await codemods.updateRcFile((rcFile: { addProvider: (path: string) => void }) => {
    rcFile.addProvider('@ai2h/adonisjs-intake/intake_provider')
  })

  await codemods.makeUsingStub(stubsRoot, 'config/intake.stub', {})

  command.logger.success('Configuration de @ai2h/adonisjs-intake terminée')
  command.logger.log('')

  command.logger.info('1. Ajoutez ces variables dans votre fichier .env :')
  command.logger.log('')
  command.logger.log('INTAKE_BASE_URL=https://intake.ai2h.tech')
  command.logger.log('INTAKE_API_KEY=itk_...')
  command.logger.log('INTAKE_PROJECT_ID=')
  command.logger.log('')

  command.logger.info('2. Déclarez-les dans start/env.ts :')
  command.logger.log('')
  command.logger.log("INTAKE_BASE_URL: Env.schema.string.optional({ format: 'url', tld: false }),")
  command.logger.log('INTAKE_API_KEY: Env.schema.string(),')
  command.logger.log('INTAKE_PROJECT_ID: Env.schema.string(),')
  command.logger.log('')

  command.logger.info(
    '3. Injectez le tiroir dans votre layout Edge (configure ne peut pas patcher les layouts — chaque app a le sien) :'
  )
  command.logger.log('')
  command.logger.log('<!-- ex. resources/views/components/layout.edge ou layouts/main.edge -->')
  command.logger.log('<body>')
  command.logger.log('  ...')
  command.logger.log('  @intakeDrawer()')
  command.logger.log('</body>')
  command.logger.log('')
  command.logger.info(
    'Placez @intakeDrawer() une seule fois, juste avant </body>, sur chaque page qui doit afficher Intake.'
  )
}
