using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Text;
using System.IO;
using System.Windows.Forms;

// Unowned so minimizing the player doesn't minimize this window.
sealed class Overlay : Form {
    public event Action Dismiss;
    readonly PrivateFontCollection fonts=new PrivateFontCollection();
    readonly Font title,artist;
    readonly float scale;
    string[] track={"SNACK music","Choose a song","Idle"};
    string levels="";
    protected override bool ShowWithoutActivation => true;
    protected override CreateParams CreateParams {get{var p=base.CreateParams;p.ExStyle|=0x08000080;return p;}}
    public Overlay(){
        FormBorderStyle=FormBorderStyle.None;ShowInTaskbar=false;TopMost=true;
        DoubleBuffered=true;StartPosition=FormStartPosition.Manual;
        BackColor=Color.FromArgb(52,21,57);Opacity=.96;
        using(var g=CreateGraphics())scale=g.DpiX/96f;
        ClientSize=new Size((int)(332*scale),(int)(116*scale));
        using(var shape=new GraphicsPath()){
            float d=36*scale;
            shape.AddArc(0,0,d,d,180,90);shape.AddArc(Width-d,0,d,d,270,90);
            shape.AddArc(Width-d,Height-d,d,d,0,90);shape.AddArc(0,Height-d,d,d,90,90);
            shape.CloseFigure();Region=new Region(shape);
        }
        fonts.AddFontFile(Path.Combine(Application.StartupPath,"ui","font.ttf"));
        var family=fonts.Families[0];
        var style=family.IsStyleAvailable(FontStyle.Regular)?FontStyle.Regular:FontStyle.Bold;
        title=new Font(family,20,style,GraphicsUnit.Pixel);
        artist=new Font(family,14,style,GraphicsUnit.Pixel);
        MouseDown+=(_,e)=>{if(e.X>=292*scale && e.Y<40*scale)Dismiss?.Invoke();};
        FormClosing+=(_,e)=>{if(e.CloseReason==CloseReason.UserClosing){e.Cancel=true;Dismiss?.Invoke();}};
    }
    public void Track(string[] fields,Rectangle area){
        track=fields;levels="";
        if(!Visible){Location=new Point(area.Right-Width-(int)(24*scale),area.Top+(int)(76*scale));Show();}
        Invalidate();
    }
    public void Wave(string bars){levels=bars;Invalidate(new Rectangle(0,(int)(78*scale),Width,Height));}
    protected override void OnPaint(PaintEventArgs e){
        var g=e.Graphics;g.ScaleTransform(scale,scale);g.SmoothingMode=SmoothingMode.AntiAlias;
        g.TextRenderingHint=TextRenderingHint.AntiAliasGridFit;
        using(var bg=new LinearGradientBrush(new Rectangle(0,0,332,116),Color.FromArgb(108,47,83),BackColor,26f))g.FillRectangle(bg,0,0,332,116);
        using(var orange=new SolidBrush(Color.FromArgb(255,103,0)))
        using(var muted=new SolidBrush(Color.FromArgb(239,206,239)))
        using(var fmt=new StringFormat{Trimming=StringTrimming.EllipsisCharacter,FormatFlags=StringFormatFlags.NoWrap}){
            if(e.ClipRectangle.Top<78*scale){
                g.FillEllipse(orange,18,15,8,8);g.DrawString(track[2],artist,muted,30,9);
                g.DrawString(track[0],title,Brushes.White,new RectangleF(15,29,300,29),fmt);
                g.DrawString(track[1],artist,muted,new RectangleF(16,55,300,21),fmt);
                using(var pen=new Pen(muted,1.7f)){g.DrawLine(pen,304,15,314,25);g.DrawLine(pen,314,15,304,25);}
            }
            for(int i=0;i<60;i++){
                int h=i<levels.Length?Math.Max(0,Math.Min(11,levels[i]-65)):0;
                g.FillRectangle(orange,17+i*5,90-h,3,2*h+2);
            }
        }
    }
    protected override void Dispose(bool disposing){if(disposing){title?.Dispose();artist?.Dispose();fonts.Dispose();}base.Dispose(disposing);}
}
