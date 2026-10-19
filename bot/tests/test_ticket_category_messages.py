"""Current product contracts. Historical design tokens and moved entry points are intentionally not required."""
from dashboard_contracts import assert_contracts


def test_ticket_category_messages_current_contract():
    assert_contracts(
        [('bot/api/ticket_panels.py',
          ('ticket_welcome_title',
           'ticket_welcome_message',
           'existing_title',
           'existing_message'),
          ()),
         ('bot/api/routes/tickets.py',
          ('has_premium_access', 'category_message_fields', 'configure=True'),
          ()),
         ('bot/cogs/commands/ticket.py',
          ('ping_roles.append(role)', 'roles=ping_roles', 'users=[user]', 'everyone=False'),
          ()),
         ('dashboard/components/dashboard/ticket-workspace.tsx',
          ('ticket_welcome_title',
           'ticket_welcome_message',
           'data.premium_configurable',
           'ticketPanelVorschau'),
          ()),
         ('dashboard/components/dashboard/ticket-panels.tsx',
          ('export { TicketPanels } from "./ticket-workspace"',),
          ())]
    )


if __name__ == "__main__":
    test_ticket_category_messages_current_contract()
