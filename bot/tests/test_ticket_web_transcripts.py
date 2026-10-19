"""Current product contracts. Historical design tokens and moved entry points are intentionally not required."""
from dashboard_contracts import assert_contracts


def test_ticket_web_transcripts_current_contract():
    assert_contracts(
        [('dashboard/components/dashboard/ticket-workspace.tsx',
          ('always_transcript',
           'setServerDraft({ ...serverDraft, always_transcript: v })',
           'api.updateTicketServer',
           'Protokolle und Archiv'),
          ()),
         ('bot/cogs/commands/ticket.py', ('always_transcript', 'transcript'), ()),
         ('bot/api/routes/tickets.py', ('always_transcript',), ())]
    )


if __name__ == "__main__":
    test_ticket_web_transcripts_current_contract()
