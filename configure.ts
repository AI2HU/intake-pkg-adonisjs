import type Configure from '@adonisjs/core/commands/configure'
import { stubsRoot } from './stubs/main.ts'

export async function configure(command: Configure) {
  const codemods = await command.createCodemods()

  await codemods.updateRcFile((rcFile: { addProvider: (path: string) => void }) => {
    rcFile.addProvider('@ai2h/adonisjs-intake/intake_provider')
  })

  await codemods.makeUsingStub(stubsRoot, 'config/intake.stub', {})

  command.logger.success('Configured @ai2h/adonisjs-intake')
  command.logger.log('')

  command.logger.info('1. Add these variables to your .env file:')
  command.logger.log('')
  command.logger.log('INTAKE_BASE_URL=https://intake.ai2h.tech')
  command.logger.log('INTAKE_API_KEY=itk_...')
  command.logger.log('INTAKE_PROJECT_ID=')
  command.logger.log('')

  command.logger.info('2. Declare them in start/env.ts:')
  command.logger.log('')
  command.logger.log("INTAKE_BASE_URL: Env.schema.string.optional({ format: 'url', tld: false }),")
  command.logger.log('INTAKE_API_KEY: Env.schema.string.optional(),')
  command.logger.log('INTAKE_PROJECT_ID: Env.schema.string.optional(),')
  command.logger.log('')

  command.logger.info(
    '3. Inject the drawer into your Edge layout (configure cannot patch layouts — each app has its own):'
  )
  command.logger.log('')
  command.logger.log('<!-- e.g. resources/views/components/layout.edge or layouts/main.edge -->')
  command.logger.log('<body>')
  command.logger.log('  ...')
  command.logger.log('  @intakeDrawer()')
  command.logger.log('</body>')
  command.logger.log('')
  command.logger.info(
    'Place @intakeDrawer() once, just before </body>, on every page that should show Intake.'
  )
  command.logger.log('')
  command.logger.info(
    'OTP mode is on by default: the drawer stays hidden until you type "intake" on the page (`shortcut` option), and owners sign in with an email code.'
  )
  command.logger.log(
    'Add owners as project contacts in Intake. INTAKE_API_KEY is only needed when otp: false.'
  )
}
